# CLAUDE.md - Project Memory: Japan Roadmap Companion

## Purpose

This file is the persistent project memory for Claude Code. Read it before making plans or edits. The product is a mobile-first interactive travel companion for a Japan trip from 20 October through 5 November 2026. It must work during the trip, not merely present a static itinerary.

The current user request and `CLAUDE_CODE_PROMPT.md` are authoritative. Existing PDFs are design references and supporting travel-plan sources. Do not let old 15-day instructions override the current 17-day plan.

## Non-negotiable facts

- Trip dates: 2026-10-20 through 2026-11-05.
- Timezone for all date logic: `Asia/Tokyo`.
- Arrival and departure airport: Tokyo Haneda (HND).
- Arrival is on 20 October in the evening; exact scheduled landing time is still unknown.
- Required overnight counts: Tokyo 3 nights, Kyoto 2 nights. **Nara is no longer fixed at 2 nights** (revised 2026-08-28 on the traveller's instruction: "Nara is too much time"). All seven Nara locations sit inside 1.2 km and total under four hours, so the second Nara day is offered as a droppable block. Nara must keep at least one night. Tokyo and Kyoto remain untouchable as *minimums*; a deliberate day trade may add nights there.
- Day count is enforced as `dropped = added + 1`: the 17 blocks minus the dropped ones plus any activated extra blocks must always yield exactly 16 travel days.
- Default active itinerary: Variant 3.
- Variant 2 keeps Teshima and Nachi as day trips from Osaka.
- Variant 3 starts the same way but excludes Teshima and Nachi.
- The source Google Maps shared-list URL is:
  `https://maps.app.goo.gl/tidAQ3nTANt4kbm6A`
- Initial source snapshot contains exactly 138 locations.
- No location may be silently removed, moved geographically, or reassigned to a different region for visual convenience.
- Not all 138 locations fit into 17 days. Dense city locations are a selectable library, not a promise that every item will be visited.
- Manual assignments, completion states, notes, priorities and locks always beat upstream sync suggestions.

## Product priorities

1. Useful on a phone while physically traveling in Japan.
2. A date-aware "Today" view with remaining plans and realistic nearby suggestions.
3. A geographically correct Japan overview and day maps.
4. Visible transport context, including Shinkansen, Limited Express, regional rail, ferry and rental-car sections.
5. Offline-safe progress and notes.
6. Honest, reviewable synchronization from the source list.
7. Quiet, modern Japanese video-game-roadmap styling.

## Visual memory

Use the visual language from `Japan-Roadtrip-15-Tage-Tokio-erweitert.pdf`:

- warm paper white;
- vermilion red and sakura pink;
- deep indigo for rail;
- moss green and pale water blue as restrained secondary colors;
- bold editorial sans-serif titles;
- thin lines, circles, seals, Torii and wave motifs;
- generous whitespace;
- subtle pixel/dither map texture;
- calm, small animations;
- no people, anime figures, random landmarks or heavy RPG chrome.

The UI language is German. Preserve Japanese original destination names. Do not use dark mode as the main identity; the desired experience is light and airy.

## Sync truth and limitations

Google Maps officially supports sharing saved lists and exporting saved data through Google Takeout, but the project must not assume a stable official Saved Lists API. Build adapters and show honest sync status.

Official references:

- [Google Maps saved lists and Takeout export](https://support.google.com/maps/answer/7280933?co=GENIE.Platform%3DDesktop&hl=en-en)
- [Google My Maps KML and CSV export](https://support.google.com/mymaps/answer/3109452?co=GENIE.Platform%3DDesktop&hl=en)
- [Google Places API Text Search (New)](https://developers.google.com/maps/documentation/places/web-service/text-search)

Preferred long-term live source if direct shared-list parsing is unreliable: a public Google My Maps KML feed or an exported CSV/JSON feed. Keep the public shared-list adapter isolated and experimental. Never scrape in the browser client, never automate a personal login, and never claim sync success when it failed.

## Day balance and walkable groups (added 2026-08-28)

The itinerary is planned in **blobs**, not in single points. Anything within 600 m
of another target (single linkage, capped at a 2.2 km group span) is one walk, and
is scheduled as a unit: one approach, then foot legs only. Without this, fourteen
photo spots in Higashiyama read as fourteen separate trips and the day looks
impossible when it is a relaxed morning. See `src/lib/cluster.ts` and the `blobs`
field of `dayFeasibility`.

`src/lib/balance.ts` runs continuously and for free. It measures every day as
`neededMin / availableMin`, groups those figures per overnight place, and simulates
every legal day trade end to end. It only proposes a trade when the whole trip
actually fits more targets and strands no more must-see places; it never proposes
dropping a day that is itself overfull. `/api/route-review` is the paid second
opinion on top and is only ever fired on an explicit tap.

Rules that must hold:

- **Every day is evaluated through `fitDay` in `src/lib/dayfit.ts`.** Never call
  `dayFeasibility` directly from a view or an advisor. It takes eight positional
  parameters and the trailing ones were routinely omitted, so "Today" was
  computing with the user's pauses and manual order while the trip view, the
  advice engine and the route balance were computing without them — the app then
  recommended moves based on a plan the user could not see anywhere.
- **Per-day settings are keyed by variant**, via `dayKey(variantId, blockId)`.
  Block 6 is a Nara day in Variant 2 and a Kyoto day in Variant 3; a bare block
  id would carry a Kyoto start time onto Nara on variant switch. `orderFor` still
  reads the old bare-block key as a fallback so existing manual orders survive.
- A pause only costs day budget while its anchor location is actually on that day.
  A pause on a checked-off or moved location silently ate minutes with no pause
  visible anywhere.
- A trade proposal must carry the exact `DayTrade` and the exact location moves it
  promises. What the card says is what applying it does.
- Extra blocks (`EXTRA_BLOCKS`, ids 100+) start empty and are only forecast while
  empty; once real targets sit on them the normal day calculation takes over.
- Never widen `WALK_LINK_KM` to make a day look better. The threshold is what a
  person will actually walk between two stops.

## Assignment rules for newly synced places

- Locked manual assignments never move.
- Find region and real coordinate first.
- Suggest days in the same region or directly along that day's travel corridor.
- Initial proximity threshold: 2.5 km in cities, 20 km in rural areas.
- Also account for visit duration, opening hours, daylight, detour and current day load.
- Produce a score, confidence and human-readable reasons.
- New items go into a review queue.
- Removed upstream items become `removed-upstream`; do not delete progress or notes.
- Teshima and Nachi remain excluded in Variant 3 unless the user explicitly changes that decision.

## Archived first-pass food layer — do not seed

The following first-pass food tables are retained only as an audit trail. They were based mainly on operational and official sources and are **superseded in full** by `Forum-curated food layer — authoritative` below. Do not use an item as a daily anchor merely because it appears in this archived section.

- Every day in both variants must expose at least one primary food anchor plus a backup or an explicitly labelled operational fallback.
- Food belongs in the chronological day plan and on the map; it is not a detached recommendations article.
- Prefer restaurants already present in the 138-location Google Maps snapshot. Their IDs remain `loc-###`.
- The additional `food-###` records below are researched additions. They are a separate seed collection and do **not** change the invariant count of 138 source-list locations.
- Never present researched opening hours as guaranteed. Show `verifiedAt`, the source link and a `check again` action. Recheck opening day, last order and reservation requirements shortly before the trip.
- Never claim live `open now` status without a configured current Places/provider response.
- Keep meal choices close to the real sequence of the day. A famous restaurant that creates a large detour is not a good daily recommendation.
- Long transfer days need portable-food fallbacks. Island and mountain days must not rely on a single venue being open.
- A lodging dinner (ryokan Kaiseki) is a real food plan, but must use `source: lodging-meal` and expose half-board confirmation and check-in deadline instead of pretending to be a public restaurant.
- Dietary preferences, allergies and target budget are still unknown. Keep these as prominent trip settings and do not silently filter the plan.
- Current research checkpoint: `2026-08-27`. Revalidate all hours in October 2026.

### Food spot additions

| ID | Area | Name | Role / specialty | Source and operational note |
|---|---|---|---|---|
| food-001 | Teshima | Teshima Art Museum Cafe | Museum-route cafe; drinks/light food | Research addition; pair with provisions because island opening is fragile |
| food-002 | Teshima | Umi no Restaurant | Island lunch candidate | Research addition; confirm Thursday service before booking ferries |
| food-003 | Katsuura / Nachi | Katsuura Nigiwai Market | Fresh Katsuura maguro bowl | Research addition; visit before Nachisan if train timing permits |
| food-004 | Nara | Shizuka (Nara Park) / 志津香 公園店 | Kamameshi lunch | Research addition; popular queue, arrive early; current Tuesday/irregular closure note |
| food-005 | Nara | Kameya / かめや | Okonomiyaki and teppanyaki | Research addition; flexible Naramachi meal; current Tuesday closure note |
| food-006 | Ine | Funaya Shokudo / 舟屋食堂 | Fresh local fish lunch | Research addition; current 11:00-15:00 and Thursday closure note |
| food-007 | Kinosaki | Kinosaki ryokan Kaiseki | Regional dinner experience | Lodging meal; book half-board and respect final check-in |
| food-008 | Kinosaki | Kinosaki Ashiyu Cafe | Light cafe/snack backup in onsen town | Research addition; verify current service hours |
| food-009 | Nagoya | Maruya Honten JR Nagoya Station | Hitsumabushi | Research addition; practical station-area dinner |
| food-010 | Nagoya | Yabaton Nagoya Station Esca | Miso-katsu | Research addition; station-area backup |
| food-011 | Ghibli Park | Flying OVEN | Sit-down park meal | Research addition; park admission/timed area access may matter |
| food-012 | Ghibli Park | Transcontinental Flight Cafe | Sandwich/pizza cafe | Research addition; good lighter backup |
| food-013 | Ghibli Park | Rotunda Kazegaoka | Onigiri/light meal near park entrance | Research addition; useful if other park cafes are crowded |
| food-014 | Nagano Station | Irohado MIDORI Nagano | Shinshu oyaki takeaway | Research addition; current 09:00-20:00, irregular closures |
| food-015 | Jigokudani | Enza Cafe | Ramen, pizza and apple pie at trail entrance | Research addition; practical before/after the monkey trail |
| food-016 | Yudanaka | Yudanaka/Shibu ryokan dinner | Local dinner at lodging | Lodging meal; confirm half-board and arrival time |
| food-017 | Fujiyoshida | Benkei / 手打うどん べんけい | Yoshida udon and inarizushi | Research addition; current irregular closure note |
| food-018 | Fujiyoshida | Roadside Station Fujiyoshida food counter | Yoshida udon / quick local food | Research addition; route-friendly backup, verify last order |
| food-019 | Hakone | Hakone ryokan Kaiseki | Dinner at lodging | Lodging meal; confirm half-board and arrival time |
| food-020 | Hakone-Yumoto | Yubadon Naokichi / 湯葉丼 直吉 | Yuba rice bowl | Research addition; use only if the actual Hakone sequence passes Yumoto |
| food-021 | Kamakura / Koshigoe | Kakiya / かきや | Shonan shirasu bowl | Research addition; near Koshigoe, current Thursday closure note |
| food-022 | Yokohama Chinatown | Yokohama Daihanten / 横浜大飯店 | Four-region Chinese dishes / optional order buffet | Research addition; practical early dinner in Chinatown |
| food-023 | Haneda T3 | TSURUTONTAN | Udon before security | Research addition; only select after Terminal 3 is confirmed |
| food-024 | Haneda T3 | SETAGAYA | Ramen before security | Research addition; Terminal 3 backup only |

### Existing list food IDs used by the itinerary

- Osaka: `loc-112` Marugame Seimen Abeno Q's Mall, `loc-117` SAKImoto bakery 大阪初號本店, `loc-119` nöjd ICE CREAM, `loc-120` 一番手 お初天神店.
- Nara: `loc-021` Mizuya Chaya.
- Kyoto: `loc-076` Men-ya Inoichi, `loc-077` Men-ya Inoichi Hanare, `loc-126` お好み焼き・焼きそば 二代目ぼん太, `loc-127` Mochi mochi, `loc-129` Pizza Strada Kyoto, `loc-132` Gion Duck Rice, `loc-136` Nishiki-Markt.
- Tokyo: `loc-004` Uotoku Izakaya, `loc-009` Shinjuku Yataien, `loc-015` Shibuya Nonbei Yokocho, `loc-051` TORAYA Akasaka Main Store, `loc-068` Yatai Rāmen Shunya Chan, `loc-088` Fish Market Tsukiji Outer Market, `loc-091` Ginza Kagari - Soba, `loc-097` Fuglen Tokyo, `loc-099` Omoide Yokocho Memory Lane.

### Variant 2 daily food plan

| Day | Food anchor(s) | Backup / fallback | Timing and route logic |
|---:|---|---|---|
| 1 | `food-023` if HND T3 and time allows; otherwise `loc-120` after Osaka arrival | `food-024` at T3 or station bento/konbini before the westbound transfer | Arrival and last-train uncertainty outrank a restaurant reservation |
| 2 | `loc-117` breakfast, `loc-112` lunch, `loc-120` dinner | `loc-119` dessert; Namba/Dotonbori flexible walk-in | All are tied to the Osaka city loop; do not cross town just for one meal |
| 3 | `food-002` lunch candidate, `food-001` museum cafe | Buy proper provisions in Okayama/Uno before the ferry | Teshima is Thursday; do not use Shima Kitchen as anchor because its current schedule lists Thu closed |
| 4 | `food-003` early maguro lunch | Pack ekiben/onigiri at Shin-Osaka plus a quick daytime Nachisan cafe | Katsuura/Nachisan has limited late food and this is an extreme rail day |
| 5 | `food-004` early kamameshi lunch | `loc-021` tea/snack; `food-005` dinner | Fits Nara Park on arrival; avoid returning to Osaka for food |
| 6 | `loc-021` park tea/light lunch, `food-005` dinner | `food-004` only if not used on Day 5 and queue fits | Full Nara day; keep one sit-down meal and one flexible option |
| 7 | `loc-132` dinner | `loc-129`; `loc-127` sweet stop | Works after Fushimi/east Kyoto without a western Kyoto detour |
| 8 | `loc-076` or `loc-077` lunch | `loc-126` dinner; `loc-136` grazing; `loc-129` if ramen queue is excessive | Choose only one Inoichi branch; preserve temple time |
| 9 | `food-006` fish lunch, `food-007` Kaiseki dinner | `food-008` light snack | Ine lunch is time-sensitive; reach the ryokan before its dinner/check-in cutoff |
| 10 | `food-009` hitsumabushi dinner | `food-010` miso-katsu | Station-area choices after rental-car return and short Shinkansen |
| 11 | `food-011` park lunch | `food-012` or `food-013`; `food-014` oyaki before 20:00 if connection permits | Avoid a long restaurant stop before the Shinano to Nagano |
| 12 | `food-015` trail lunch | `food-014` takeaway before collecting the car; emergency konbini provisions | Long Nagano-to-Fuji drive; `food-017` only if arrival is comfortably before closing |
| 13 | `food-017` Yoshida udon lunch, `food-019` Kaiseki dinner | `food-018` quick local lunch | Eat before leaving Fuji and protect Hakone ryokan check-in |
| 14 | `food-021` shirasu lunch | `food-022` early Chinatown dinner | Koshigoe is the efficient shirasu stop; use Chinatown only if the day is still on time |
| 15 | `loc-097` coffee, `loc-004` dinner | `loc-015` drinks/snacks | West Tokyo to Shibuya sequence; Ghibli Museum ticket time remains the anchor |
| 16 | `loc-088` breakfast/early lunch, `loc-091` later lunch | `loc-009`, `loc-068` or `loc-099` for the evening | Natural east-to-Ginza-to-Shinjuku progression |
| 17 | `food-023` if Terminal 3 is confirmed | `food-024` at T3; otherwise resolve a same-terminal official airport restaurant | Terminal is unknown; never send the user across terminals just for food |

### Variant 3 daily food plan

| Day | Food anchor(s) | Backup / fallback | Timing and route logic |
|---:|---|---|---|
| 1 | `food-023` if HND T3 and time allows; otherwise `loc-120` after Osaka arrival | `food-024` at T3 or station bento/konbini | Keep the meal conditional on immigration and the westbound connection |
| 2 | `loc-117` breakfast, `loc-112` lunch, `loc-120` dinner | `loc-119` dessert | Compact Osaka city loop |
| 3 | `food-004` early kamameshi lunch | `loc-021` tea/snack; `food-005` dinner | Osaka-to-Nara arrival flows directly into Nara Park |
| 4 | `loc-021` park tea/light lunch, `food-005` dinner | `food-004` if not used Day 3 | Full Nara day with minimal backtracking |
| 5 | `loc-132` dinner | `loc-129`; `loc-127` sweet stop | Fushimi and east Kyoto route |
| 6 | `loc-076` or `loc-077` lunch | `loc-126` dinner; `loc-136` grazing; `loc-129` if queues are long | Kyoto core day; never queue for both Inoichi branches |
| 7 | `food-006` fish lunch, `food-007` Kaiseki dinner | `food-008` light snack | Protect Ine lunch service and Kinosaki check-in |
| 8 | `food-009` hitsumabushi dinner | `food-010` miso-katsu | Near Nagoya Station after the road segment |
| 9 | `food-011` park lunch | `food-012` or `food-013`; `food-010` dinner back in Nagoya | No onward-travel pressure; park dining can be enjoyed calmly |
| 10 | `food-015` trail lunch, `food-016` ryokan dinner | `food-014` oyaki takeaway at Nagano Station | Align lunch with the monkey trail and dinner with the onsen stay |
| 11 | `food-017` only if Fujiyoshida arrival is early enough | `food-018` or konbini provisions; eat a proper lunch before the long drive | Yudanaka-Hottarakashi-Fuji is long; do not manufacture a late restaurant sprint |
| 12 | `food-017` Yoshida udon lunch | `food-018`; local lodging dinner | Fuji weather-buffer day supports a relaxed local lunch |
| 13 | `food-018` quick lunch, `food-019` Kaiseki dinner | `food-017` if not used on Day 12 | Protect Hakone ryokan check-in |
| 14 | `food-021` shirasu lunch | `food-022` early Chinatown dinner | Use Chinatown only if Kamakura/Hakone timing remains healthy |
| 15 | `loc-097` coffee, `loc-004` dinner | `loc-015` drinks/snacks | West Tokyo and Shibuya |
| 16 | `loc-088` breakfast/early lunch, `loc-091` later lunch | `loc-009`, `loc-068` or `loc-099` in the evening | East Tokyo to Ginza to Shinjuku |
| 17 | `food-023` if Terminal 3 is confirmed | `food-024` at T3; otherwise resolve a same-terminal official airport restaurant | Terminal-dependent departure meal |

### Food research references

- Teshima restaurant directory, current-day warnings and Shima Kitchen schedule: <https://teshima-navi.jp/en/restaurants/>, <https://teshima-navi.jp/en/meguru-2/> and <https://teshima-navi.jp/spot_en/shima-kitchen-2/>
- Ine Funaya Shokudo: <https://www.ine-kankou.jp/e_taste/funayasyokudou>
- Kinosaki dining directory: <https://visitkinosaki.com/dining/>
- Katsuura/Nachisan food context: <https://www.tb-kumano.jp/en/places/katsuura/> and <https://www.tb-kumano.jp/en/2024/12/13/13833/>
- Nara Shizuka and Kameya: <https://www.visitnara.jp/venues/D00206/> and <https://www.visitnara.jp/venues/D00072/>
- Ghibli Park food: <https://ghibli-park.jp/en/food/>
- Nagoya food search: <https://www.nagoya-info.jp/en/gourmet/?s_freeword=Hitsumabushi>
- Irohado MIDORI Nagano: <https://irohado.com/en/pages/midori-nagano>
- Enza Cafe: <https://www.snowmonkeyresorts.com/eats/enzacafe/>
- Fujiyoshida Benkei and local food guide: <https://fujiyoshida.net/en/see-and-do/103> and <https://fujiyoshida.net/en/tastes>
- Kamakura Kakiya and shirasu context: <https://visit.trip-kamakura.com/things-to-do/kakiya-ryokan/> and <https://visit.trip-kamakura.com/about/>
- Yokohama Chinatown official dining feature: <https://www.welcome.city.yokohama.jp/gourmet/chinatown/>
- Haneda official restaurant search: <https://tokyo-haneda.com/en/shop_and_dine/search_r.html>

## Forum-curated food layer — authoritative

This is the only food section that may be used to seed the app and the two daily plans. The goal is not to collect famous names: it is to select unusually good, route-compatible meals supported by real first-hand forum discussion.

### Curation contract

- Reddit is excluded. SEO listicles, influencer roundups and generic `best restaurants` search results are not evidence.
- An `anchor` normally needs at least one detailed first-hand forum report or a repeated recommendation by a clearly identifiable local/destination contributor. A current official page or Tabelog listing then verifies that the business still exists and exposes usable hours; it does not prove food quality by itself.
- Each record keeps forum evidence and operational evidence separate. Store the forum, thread title, URL, evidence type, short paraphrase and research date.
- Exceptions are allowed only for `island-constraint`, `captive-site`, `lodging-meal` and `airport-logistics`. Show the exception in the UI; never dress it up as a culinary discovery.
- A chain or convenience venue may be a fallback, never an anchor, except where the traveller is captive in a park, on an island or at the airport.
- Keep negative findings. `rejected` items must not silently return as anchors after sync or re-ranking.
- Route fit, feasible service hours and reservation/check-in cutoffs can overrule reputation. In particular, a dinner-only forum favourite is not a valid lunch anchor for a day trip.
- Recheck every opening day, last order and booking rule in October 2026. The research checkpoint below is `2026-08-27`.
- Unknown dietary restrictions and target budget remain visible trip settings. Offer a casual and a splurge choice where the route supports both.

### Forum-curated spot registry

The pre-existing `loc-###` restaurants remain part of the 138-location source snapshot. The `food-###` records are a separate researched collection and do not alter that invariant.

| ID | Area | Name | State / role | Why it survived the forum review | Operational verification |
|---|---|---|---|---|---|
| food-001 | Teshima | Teshima Art Museum Cafe | fallback; `island-constraint` | On-route inside the museum; not claimed as a destination restaurant | Teshima official restaurant/schedule pages; confirm Thursday service |
| food-002 | Teshima | Umi no Restaurant | conditional anchor; `island-constraint` | Teshima forum discussions repeatedly stress the island's very limited food supply; this is the practical sit-down candidate, with provisions still mandatory | Teshima official directory; confirm Thursday service and reserve if offered |
| food-004 | Nara | Shizuka Nara Park / 志津香 公園店 | anchor | Nara forum locals repeatedly recommend its kamameshi; popular queue is explicitly part of the plan | Visit Nara venue page; Tuesday/irregular closures, arrive before opening |
| food-006 | Ine | Funaya Shokudo / 舟屋食堂 | anchor; route exception | The route has very little slack and this official local-fish room sits directly at the Ine stop; no stronger forum-supported detour justified itself | Ine Tourism; currently 11:00–15:00, Thursday closed |
| food-007 | Kinosaki | Ryokan half-board dinner | anchor; `lodging-meal` | Kinosaki forum regulars consistently say the town experience is the ryokan dinner and breakfast, not hunting for a late walk-in | Confirm half-board, seasonal menu and final check-in with the chosen ryokan |
| food-009 | Nagoya Station | Maruya Honten JR Nagoya | anchor | Detailed FlyerTalk trip report calls its hitsumabushi a trip highlight and praises the unagi; station location is ideal after car return | Verify current JR Nagoya branch hours and queue system |
| food-011 | Ghibli Park | Flying OVEN | fallback; `captive-site` | Food is a park-logistics problem, not a foodie target; use only because it prevents losing a timed park day | Ghibli Park official food page and area-admission rules |
| food-012 | Ghibli Park | Transcontinental Flight Cafe | fallback; `captive-site` | Lighter operational alternative inside the park | Ghibli Park official food page |
| food-013 | Ghibli Park | Rotunda Kazegaoka | fallback; `captive-site` | Onigiri/quick meal if timed areas are crowded | Ghibli Park official food page |
| food-014 | Nagano Station | Irohado MIDORI Nagano | takeaway fallback | Route-compatible Shinshu oyaki before a connection; not presented as the day's culinary event | Irohado official branch page |
| food-015 | Jigokudani | Enza Cafe | operational fallback | Directly at the monkey-trail entrance; forum trip reports support eating near the trail but not a major detour | Current Enza/Snow Monkey Resorts page |
| food-016 | Yudanaka/Shibu | Ryokan dinner and breakfast | anchor; `lodging-meal` | Yudanaka forums strongly favour eating at the ryokan because rural evening options are sparse; destination contributors report good stays/meals | Confirm half-board and arrival deadline with the chosen ryokan |
| food-019 | Hakone | Ryokan Kaiseki | anchor; `lodging-meal` | Ryokan forum reports emphasise strict early meal times and the meal as part of the stay | Confirm half-board, meal time and check-in deadline |
| food-021 | Kamakura/Koshigoe | Kakiya / かきや | anchor | Shirasu is the route-specific local meal and Kakiya sits beside the Enoden/Koshigoe sequence instead of causing a detour | Official Kamakura tourism page; Thursday closed on current schedule |
| food-023 | Haneda T3 | TSURUTONTAN | fallback; `airport-logistics` | Terminal contingency only, never a culinary anchor | Haneda official restaurant search; use only if Terminal 3 is confirmed |
| food-024 | Haneda T3 | SETAGAYA | fallback; `airport-logistics` | Same-terminal backup only | Haneda official restaurant search |
| food-025 | Osaka/Abeno | Abeton / あべとん | anchor | A Tokyo-based contributor in an Osaka food forum recommends it directly; its Abeno location fits the Q's Mall/Tennoji loop | Verify current official/Tabelog hours and closure day |
| food-026 | Osaka/Dotonbori | Mizuno / 美津の | conditional anchor | Detailed community reports rate its Osaka-style okonomiyaki very highly; use only with an acceptable queue | Verify current hours; queue cap of 30 minutes |
| food-027 | Nara | Hiraso Nara / 平宗 奈良店 | anchor/backup | Nara destination contributor names it as a favourite for kakinoha-zushi, a genuinely local speciality | Hiraso official site; verify dine-in cutoff |
| food-028 | Nara | Udon Fukutoku / うどん 福徳 | anchor | First-hand Nara day-trip report praises both the handmade udon and unusually warm service; a local expert subsequently planned to visit | Verify current map listing/official social presence and closure day |
| food-029 | Kyoto/Arashiyama | Shoraian / 松籟庵 | anchor; reservation | Multiple detailed FlyerTalk diners call the tofu-kaiseki lunch a favourite meal and prefer it to the more obvious yudofu choices | Official site: reserve; Wednesday closed on current schedule |
| food-030 | Kyoto/Kawaramachi | Tatsumi / たつみ | casual anchor | Kyoto local repeatedly recommends it for sake, kizushi, vegetable tempura and skewers; local atmosphere rather than hype | Verify current hours/closure; expect standing or compact seating |
| food-031 | Kyoto | Muromachi Kaji / 室町和久傳ではなく 室町加地 | splurge anchor; reservation | Forum contributors recommend this small counter kappo for excellent food at a comparatively fair price | Current Tabelog: dinner, nine counter seats, Thursday closed; reserve |
| food-032 | Kii-Katsuura | Iroha Sushi / いろは寿司 | day-trip anchor | The forum's strongest Katsuura favourite is dinner-only; Iroha is the best operationally viable fresh-tuna lunch rather than pretending the timing does not matter | Official shop page: lunch 11:00–13:30, Wednesday closed |
| food-033 | Kii-Katsuura | Ichirin / 一輪 | `rejected-for-itinerary` | Detailed Kumano forum report praises the tuna sashimi, tofu and squid tempura, but it is a dinner choice and cannot serve the Osaka–Nachi day trip | Keep as evidence/revisit candidate; never seed on Day 4 |
| food-034 | Nagoya | Misen / 味仙 | anchor/backup | Nagoya forum contributors specifically recommend its spicy, garlicky Taiwan ramen as a local signature | Select the branch that fits Nagoya Station or the hotel; verify hours |
| food-035 | Yudanaka | Japanese Dining GOEN | fallback only | Yudanaka forum discussion treats GOEN as the sensible casual fallback when ryokan dinner was not booked | Verify current hours; do not replace half-board without reason |
| food-036 | Kawaguchiko | Kosaku / 甲州ほうとう小作 河口湖店 | anchor | Forum contributors point to Kosaku for hoto; repeat diners report rustic noodles and local vegetables. It survives newer negative reports about Hoto Fudo | Verify current hours and last order; eat early on transfer days |
| food-037 | Kichijoji | Satou Steakhouse / さとう | splurge anchor | Several independent first-hand forum reports describe the upstairs steak meal as a personal Tokyo highlight; distinguish it from only queueing for the street croquette | Verify reservations/queue and current upstairs service |
| food-038 | Shibuya | Morimoto / 森本 | dinner anchor | Long-form Tokyo food report records a Japanese companion calling its tsukune the best; excellent fit after the west-Tokyo/Shibuya day | Verify current hours and reserve if possible |
| food-039 | Shibuya | Kaiten Sushi Ginza Onodera Musuko | dinner backup | A detailed 2025 FlyerTalk report calls it the reviewer's best kaiten-sushi experience, praising red-vinegar rice, akami and uni | Verify branch name, hours and queue before the trip |
| food-040 | Kanda | Kanda Matsuya / 神田まつや | lunch anchor | Tokyo destination contributors repeatedly group it among Kanda's classic, reliable soba houses | Verify current closure; avoid weekday 12:00–13:00 queue peak |
| food-041 | Asakusa/Minowa | Dote-no-Iseya / 土手の伊勢屋 | optional anchor | Detailed forum account describes a four-generation shitamachi tempura house with anago and a non-touristy, no-nonsense character | Older forum evidence: current existence, hours and cash rules require fresh verification |
| food-042 | Nakameguro | Azabu Kogaiken Nakameguro / 麻布笄軒 | optional west-Tokyo dinner | Recent long-form FlyerTalk trip report strongly praises the omurice and the whole meal | Verify current branch and reservation/queue |

### Explicit rejects and demotions

- `food-003` Katsuura Nigiwai Market: demoted to weather/queue backup; `food-032` is the proper lunch anchor.
- `food-005` Kameya: remains a neutral nearby option, not a forum-curated anchor.
- `food-008` Kinosaki Ashiyu Cafe: snack only; the ryokan meal is the anchor.
- `food-010` Yabaton and `loc-112` Marugame Seimen: emergency convenience only, not primary recommendations.
- Hoto Fudo: rejected as an anchor. Older forum mentions are outweighed by repeated poor 2026 first-hand reports about food and service; use `food-036` Kosaku.
- Shima Kitchen on Teshima: rejected for Variant 2 because the current official schedule closes Tuesday–Friday and the trip falls on Thursday.
- `food-022` Yokohama Daihanten and Chinatown all-you-can-eat restaurants: rejected as anchors. Multiple forum locals/travellers describe the area as tourist-oriented and warn that buffet/tout-driven options are usually weak. Chinatown may remain a walk/snack stop.
- Random Tsukiji skewers: rejected. Recent forum contributors advise arriving early and avoiding overpriced social-media-oriented stick food; the market is an exploration stop, not a guaranteed meal.
- The original list restaurants remain visible as user-saved candidates, but a saved pin is not evidence of quality and gives it no automatic anchor status.

### Variant 2 authoritative daily food plan

| Day | Primary plan | Strong backup / exception | Route logic |
|---:|---|---|---|
| 1 | Same-terminal Haneda meal only if needed | `food-023`/`food-024` if T3; otherwise station bento before the westbound transfer | Immigration and last train decide the evening; no reservation |
| 2 | `food-025` Abeton at Abeno/Tennoji; `food-026` Mizuno for Dotonbori dinner if queue ≤30 min | `loc-117` breakfast; saved-list dessert `loc-119`; `loc-112` emergency only | Two genuinely local Osaka meals on the city loop |
| 3 | `food-002` if Thursday service is confirmed; `food-001` at the museum | Buy a proper lunch/bento in Okayama or Uno before boarding | Teshima has little food and no reliable improvisation; this is an island-constraint day |
| 4 | `food-032` Iroha Sushi lunch if the Kuroshio/bus timing permits | Pack an ekiben/onigiri in Shin-Osaka; `food-033` Ichirin is explicitly unusable because it is dinner-only | Do not risk the Nachi connection for lunch |
| 5 | `food-004` Shizuka before the queue | `food-027` Hiraso for kakinoha-zushi | Both sit directly on the Nara arrival/Park sequence |
| 6 | `food-028` Udon Fukutoku | `food-027` Hiraso if not used; `loc-021` for tea only | A proper local lunch without repeating Day 5 |
| 7 | `loc-076` or `loc-077` Inoichi lunch; `food-031` Muromachi Kaji dinner as the reservation splurge | `food-030` Tatsumi for a casual evening | Monday route from south/east Kyoto; choose splurge or casual, not both |
| 8 | `food-029` Shoraian reservation lunch | `food-030` Tatsumi dinner; saved-list Kyoto pins remain optional | Tuesday Arashiyama/core day; Shoraian is open on the current schedule |
| 9 | `food-006` Funaya Shokudo lunch; `food-007` ryokan half-board | Portable snack in the car | Current visit is Wednesday, compatible with Funaya; reach Kinosaki before dinner cutoff. Late October is before the main winter crab season, so do not promise crab |
| 10 | `food-009` Maruya Honten | `food-034` Misen; Yabaton only emergency | Both fit the Nagoya station/hotel end of the drive |
| 11 | Light park meal via `food-011`/`012`/`013` | `food-014` oyaki for the train | Captive-site exception; this is not presented as a foodie day |
| 12 | Ryokan breakfast, then `food-015` only if trail timing needs it | Portable lunch before the long drive; lodging dinner after Fuji arrival | Longest road day; no artificial restaurant sprint |
| 13 | `food-036` Kosaku hoto lunch; `food-019` Hakone ryokan dinner | `food-018` only as quick fallback | Eat early at Fuji and protect the Hakone check-in/meal time |
| 14 | `food-021` Kakiya shirasu lunch | Skip a forced Chinatown meal; eat near the Tokyo hotel if the day runs late | Chinatown is a walk, not a food anchor |
| 15 | `food-037` Satou Steakhouse lunch; `food-038` Morimoto dinner | `food-039` Onodera Musuko or `food-042` Kogaiken | Kichijoji → Shibuya/Nakameguro corridor |
| 16 | `food-040` Kanda Matsuya lunch | `food-041` Dote-no-Iseya if tempura is the priority; Tsukiji only for selective browsing | East Tokyo → Kanda → Ginza/Shinjuku, with no tourist-stick-food assumption |
| 17 | Breakfast near the hotel if departure time allows | Same-terminal Haneda official search; `food-023`/`024` only for T3 | Terminal and departure time remain unknown |

### Variant 3 authoritative daily food plan

| Day | Primary plan | Strong backup / exception | Route logic |
|---:|---|---|---|
| 1 | Same-terminal Haneda meal only if needed | `food-023`/`food-024` if T3; otherwise station bento | Protect the westbound connection |
| 2 | `food-025` Abeton; `food-026` Mizuno if queue ≤30 min | `loc-117`, `loc-119`; `loc-112` emergency only | Compact Osaka route |
| 3 | `food-004` Shizuka | `food-027` Hiraso | Arrival flows into Nara Park |
| 4 | `food-028` Udon Fukutoku | `food-027`; `loc-021` tea only | Full Nara day without repetition |
| 5 | Inoichi (`loc-076` or `077`) lunch; `food-031` Muromachi Kaji reservation dinner | `food-030` Tatsumi | Saturday south/east Kyoto; both evening choices fit |
| 6 | `food-029` Shoraian reservation lunch | `food-030` Tatsumi dinner | Sunday Arashiyama/core day |
| 7 | `food-006` Funaya Shokudo; `food-007` ryokan half-board | Portable car snack | Monday service fits; protect Kinosaki dinner cutoff and do not promise winter crab in October |
| 8 | `food-009` Maruya Honten | `food-034` Misen | Nagoya station/hotel after the road segment |
| 9 | Light Ghibli meal only; serious dinner at whichever of `food-009` or `food-034` was not used | Official park cafes | The extra Nagoya night makes a real city dinner possible |
| 10 | `food-015` trail-side fallback; `food-016` Yudanaka ryokan dinner | `food-014` oyaki; `food-035` GOEN only if half-board failed | Onsen lodging meal is the destination meal |
| 11 | Proper ryokan breakfast before departure | Portable road lunch; early `food-036` only if arrival is genuinely comfortable | Yudanaka–Hottarakashi–Fuji is long |
| 12 | `food-036` Kosaku hoto lunch | Saved-list Fujiyoshida udon only as a second choice; lodging dinner | Fuji buffer day supports the unhurried local meal |
| 13 | Early route-compatible lunch; `food-019` Hakone ryokan dinner | `food-018` quick fallback | Protect Hakone meal/check-in time |
| 14 | `food-021` Kakiya shirasu lunch | No forced Chinatown dinner; eat near the Tokyo hotel | Forum evidence does not justify the tourist-area buffet |
| 15 | `food-037` Satou Steakhouse; `food-038` Morimoto | `food-039` or `food-042` | West Tokyo → Shibuya corridor |
| 16 | `food-040` Kanda Matsuya | `food-041`; selective Tsukiji browsing only | East Tokyo progression |
| 17 | Breakfast near the hotel if feasible | Same-terminal Haneda official search | Airport-logistics exception |

### Forum and operational evidence ledger

- Osaka: Tripadvisor forum `Food, food, food – Osaka` <https://www.tripadvisor.com/ShowTopic-g298566-i2803-k14169266-Food_food_food-Osaka_Osaka_Prefecture_Kinki.html>; Osaka-style okonomiyaki discussion <https://www.tripadvisor.com/ShowTopic-g298566-i2803-k3308800-Okonomiyaki-Osaka_Osaka_Prefecture_Kinki.html>.
- Nara: local `Nara must eats` discussion <https://www.tripadvisor.com/ShowTopic-g298198-i3749-k4922682-o10-Nara_must_eats-Nara_Nara_Prefecture_Kinki.html>; detailed Nara day-trip report <https://www.tripadvisor.com/ShowTopic-g298198-i3749-k14742029-Nara_A_Day_trip_report-Nara_Nara_Prefecture_Kinki.html>; Shizuka official <https://www.visitnara.jp/venues/D00206/>; Hiraso official <https://hiraso.jp/page/2/>.
- Kyoto: Kyoto-local izakaya thread <https://www.tripadvisor.com/ShowTopic-g298564-i2712-k14811848-Restaurant_recommendations_Izkaya_in_Kyoto-Kyoto_Kyoto_Prefecture_Kinki.html>; Kyoto dinner-area follow-up <https://www.tripadvisor.com/ShowTopic-g298563-i24130-k15493396-Places_Areas_for_Dinner_in_Kyoto-Kyoto_Prefecture_Kinki.html>; kappo discussion <https://www.tripadvisor.com/ShowTopic-g298564-i2712-k14714860-Kaiseki_restaurants_recommendations-Kyoto_Kyoto_Prefecture_Kinki.html>; Shoraian official <https://www.shoraian.com/>; current Muromachi Kaji listing <https://tabelog.com/en/kyoto/A2601/A260201/26018600/dtlmenu/>.
- Teshima: traveller discussion of limited island services <https://www.tripadvisor.com/ShowTopic-g294232-i525-k14814168-Naoshima_and_Teshima_islands-Japan.html>; official directory/schedule <https://teshima-navi.jp/en/restaurants/> and <https://teshima-navi.jp/en/meguru-2/>.
- Katsuura/Nachi: first-hand Kumano/Wakayama food report <https://www.tripadvisor.com/ShowTopic-g294232-i525-k11943577-Trip_Report_Wakayama_Prefecture_and_Parts_of_Kumano_Kodo-Japan.html>; Katsuura/Nachi planning discussion <https://www.tripadvisor.com/ShowTopic-g298203-i10180-k7150035-Osaka_Katsuura_Nachi_Hongu_Help-Wakayama_Prefecture_Kinki.html>; Iroha Sushi official <https://www.irohasushi.jp/shop>.
- Kinosaki: ryokan-food discussion <https://www.tripadvisor.com/ShowTopic-g294232-i525-k8931106-A_nice_but_not_too_expensive_ryokan_in_Kinosaki-Japan.html>; seasonal crab timing <https://www.tripadvisor.com/ShowTopic-g294232-i525-k14813680-Kinosaki_Onsen_vs_Arima_Kobe_vs_Nachi_Katsuura-Kyoto_Kyoto_Prefecture_Kinki.html>.
- Nagoya: first-hand Maruya hitsumabushi report <https://www.flyertalk.com/forum/trip-reports/1572077-snowboarding-nagano-feat-tg-f-nh-f.html?styleid=24>; Nagoya-speciality discussion <https://www.tripadvisor.com/ShowTopic-g303148-i30252-k11806050-Nagoya_what_to_do_there-Hamamatsu_Shizuoka_Prefecture_Tokai_Chubu.html>; Misen recommendation <https://www.tripadvisor.com/ShowTopic-g298106-i5100-k4308245-Suggested_Time_Spent_at_Nagoya_Attractions-Nagoya_Aichi_Prefecture_Tokai_Chubu.html>.
- Yudanaka/Jigokudani: Yudanaka dinner discussion <https://www.tripadvisor.com/ShowTopic-g298117-i13481-k15317131-Anyone_know_of_any_kaiseki_restaurants_by_yudanaka_station-Nagano_Prefecture_Koshinetsu_C.html>; rural-ryokan discussion <https://www.flyertalk.com/forum/japan/1492371-nagano-yamanouchi-machi-hotels-inns-printerfriendly.html>; Enza official <https://www.snowmonkeyresorts.com/eats/enzacafe/>.
- Fuji: hoto discussion <https://www.tripadvisor.com/ShowTopic-g294232-i525-k14705322-Ryokan_to_have_Hoto_Noodles-Japan.html>; recent Hoto Fudo reports <https://www.tripadvisor.com/Restaurant_Review-g1165976-d1664155-Reviews-Hoto_Fudo_Kawaguchiko_Ekimae-Fujikawaguchiko_machi_Minamitsuru_gun_Yamanashi_Pre.html>; Kosaku community reports <https://www.tripadvisor.com/Restaurant_Review-g1165976-d1664157-Reviews-Kosaku_Hoto_Kosaku_Kawaguchiko-Fujikawaguchiko_machi_Minamitsuru_gun_Yamanashi_P.html>.
- Kamakura/Yokohama: Chinatown discussion <https://www.tripadvisor.com/ShowTopic-g298173-i5001-k14872889-Chinatown-Yokohama_Kanagawa_Prefecture_Kanto.html>; FlyerTalk Chinatown caution <https://www.flyertalk.com/forum/japan/1984894-chinese-food-spots-recommended-tokyo.html>; Kamakura tourist-food caution <https://www.flyertalk.com/forum/japan/2141649-enoshima-kamakura-turbo-saturday-morning-style-printerfriendly.html>; Kakiya official <https://visit.trip-kamakura.com/things-to-do/kakiya-ryokan/>.
- Tokyo: 2025 non-high-end sushi report <https://www.flyertalk.com/forum/japan/1415467-best-non-high-end-sushi-tokyo-17-printerfriendly.html>; Satou discussion <https://www.tripadvisor.com/ShowTopic-g298184-i861-k6505486-Satou_Steakhouse-Tokyo_Tokyo_Prefecture_Kanto.html>; long-form Morimoto report <https://www.flyertalk.com/forum/diningbuzz/490849-culinary-report-few-months-tokyo.html>; Kanda soba discussion <https://www.tripadvisor.com/ShowTopic-g298184-i861-k11541481-Soba_in_Kanda-Tokyo_Tokyo_Prefecture_Kanto.html>; recent Tsukiji discussion <https://www.tripadvisor.com/ShowTopic-g298184-i861-k14855450-Tsukiji_market_now-Tokyo_Tokyo_Prefecture_Kanto.html>; recent Kogaiken report <https://www.flyertalk.com/forum/japan/2208670-hack-my-tokyo-itinerary.html?nojs=1>.
- Airport/park operational exceptions: Haneda official restaurant search <https://tokyo-haneda.com/en/shop_and_dine/search_r.html>; Ghibli Park official food page <https://ghibli-park.jp/en/food/>.

## Variant 2 itinerary

| Day | Date | Base / route | Overnight | Main transport |
|---:|---|---|---|---|
| 1 | 2026-10-20 | Haneda to Osaka at night | Osaka 1/4 | Nozomi if reachable, otherwise night-bus or HND fallback |
| 2 | 2026-10-21 | Osaka city | Osaka 2/4 | Metro / walk |
| 3 | 2026-10-22 | Teshima day trip from Osaka | Osaka 3/4 | Shinkansen, regional rail, ferry |
| 4 | 2026-10-23 | Nachi day trip from Osaka | Osaka 4/4 | Kuroshio, local bus |
| 5 | 2026-10-24 | Osaka to Nara | Nara 1/2 | Regional rail |
| 6 | 2026-10-25 | Nara | Nara 2/2 | Walk / bus |
| 7 | 2026-10-26 | Nara to Kyoto, south and east | Kyoto 1/2 | Regional rail / metro |
| 8 | 2026-10-27 | Kyoto core favorites | Kyoto 2/2 | Walk / bus / metro |
| 9 | 2026-10-28 | Kyoto to Ine to Kinosaki | Kinosaki | Rental car |
| 10 | 2026-10-29 | Kinosaki to Gifu to Nagoya | Nagoya | Rental car, short Shinkansen |
| 11 | 2026-10-30 | Ghibli Park, then Nagano | Nagano | Linimo, Limited Express Shinano |
| 12 | 2026-10-31 | Jigokudani to Fuji | Kawaguchiko | Rental car |
| 13 | 2026-11-01 | Fuji to Hakone | Hakone | Rental car |
| 14 | 2026-11-02 | Hakone to Kamakura/Yokohama to Tokyo | Tokyo 1/3 | Rental car, then rail |
| 15 | 2026-11-03 | Tokyo west and Shibuya | Tokyo 2/3 | Metro / JR |
| 16 | 2026-11-04 | Tokyo east, Ginza and Shinjuku | Tokyo 3/3 | Metro / JR |
| 17 | 2026-11-05 | Haneda departure | - | Airport rail |

Variant 2 warning: Teshima and Nachi are two demanding day trips immediately after a late westbound arrival. Teshima remains defensible for high art/architecture priority. Nachi is the weakest time-value day because of roughly eight hours of transport.

## Variant 3 itinerary (default)

| Day | Date | Base / route | Overnight | Main transport |
|---:|---|---|---|---|
| 1 | 2026-10-20 | Haneda to Osaka at night | Osaka 1/2 | Nozomi if reachable, otherwise night-bus or HND fallback |
| 2 | 2026-10-21 | Osaka city | Osaka 2/2 | Metro / walk |
| 3 | 2026-10-22 | Osaka to Nara | Nara 1/2 | Regional rail |
| 4 | 2026-10-23 | Nara | Nara 2/2 | Walk / bus |
| 5 | 2026-10-24 | Nara to Kyoto, south and east | Kyoto 1/2 | Regional rail / metro |
| 6 | 2026-10-25 | Kyoto core favorites | Kyoto 2/2 | Walk / bus / metro |
| 7 | 2026-10-26 | Kyoto to Ine to Kinosaki | Kinosaki | Rental car |
| 8 | 2026-10-27 | Kinosaki to Gifu to Nagoya | Nagoya 1/2 | Rental car, short Shinkansen |
| 9 | 2026-10-28 | Ghibli Park without onward-travel stress | Nagoya 2/2 | Linimo / bus |
| 10 | 2026-10-29 | Nagoya to Jigokudani/Yudanaka | Yudanaka | Limited Express Shinano, rental car |
| 11 | 2026-10-30 | Yudanaka via Hottarakashi to Fuji | Kawaguchiko 1/2 | Rental car |
| 12 | 2026-10-31 | Fuji weather-buffer day | Kawaguchiko 2/2 | Rental car |
| 13 | 2026-11-01 | Fuji to Hakone | Hakone | Rental car |
| 14 | 2026-11-02 | Hakone to Kamakura/Yokohama to Tokyo | Tokyo 1/3 | Rental car, then rail |
| 15 | 2026-11-03 | Tokyo west and Shibuya | Tokyo 2/3 | Metro / JR |
| 16 | 2026-11-04 | Tokyo east, Ginza and Shinjuku | Tokyo 3/3 | Metro / JR |
| 17 | 2026-11-05 | Haneda departure | - | Airport rail |

Variant 3 value: the two saved days become a full no-transfer Ghibli Park day and a second Fuji night/weather window. This is the recommended active itinerary.

## Transport memory

- HND to Osaka on 20 October is conditional until the exact landing time is known.
- There is no planned night train.
- If immigration and baggage allow it, use the last practical Nozomi from Shinagawa.
- If the train is missed, show a night-bus option and an HND safety-night fallback rather than pretending certainty.
- Do not use a rental car inside Tokyo, Kyoto, Nara or central Osaka.
- Rental block 1: Kyoto to Ine to Kinosaki to Gifu-Hashima.
- Short guaranteed Shinkansen experience: Gifu-Hashima to Nagoya.
- Nagoya to Nagano: Limited Express Shinano.
- Rental block 2: Nagano/Jigokudani through Fuji and Hakone, returned before central Tokyo.
- Variant 2 Teshima: Shinkansen plus regional rail plus ferry.
- Variant 2 Nachi: Limited Express Kuroshio plus local bus.
- Transport is a first-class UI entity, not merely text inside a day's notes.

## Booking memory

Highest booking risk:

1. Ghibli Park.
2. Ghibli Museum.
3. Teshima Art Museum and ferry coordination, Variant 2 only.
4. Kinosaki ryokan with Kaiseki and check-in deadline.
5. One-way rental-car blocks and ETC.
6. Shinkansen after exact arrival timing is known.
7. Shibuya Sky and optional USJ only after day choices are final.

## Location seed

The table below is the canonical initial snapshot. It contains exactly 138 entries in the original list order. Day hints are candidate clusters, not a promise that all items fit. Every item must remain searchable even if it is optional, excluded or unassigned.

| ID | Region | Exact source name | Variant 2 day hint | Variant 3 day hint |
|---|---|---|---|---|
| loc-001 | Kyoto | 34°59'41.2"N 135°47'03.7"E (Fotospot) | 7-8 | 5-6 |
| loc-002 | Yamanashi / Fuji | Arakurayama Sengen Park Observation Deck | 12-13 | 11-12 |
| loc-003 | Nagano | Jigokudani Yaen Kōen | 12 | 10 |
| loc-004 | Tokio | Uotoku Izakaya | 15-16 | 15-16 |
| loc-005 | Tokio | 35°43'35.5"N 139°41'44.0"E | 15-16 | 15-16 |
| loc-006 | Tokio | ルマ・いなりや | 15-16 | 15-16 |
| loc-007 | Tokio | 35°39'25.6"N 139°44'44.6"E | 15-16 | 15-16 |
| loc-008 | Tokio | Tokyo International Forum | 15-16 | 15-16 |
| loc-009 | Tokio | Shinjuku Yataien | 15-16 | 15-16 |
| loc-010 | Tokio | Asakusa Culture Tourist Information Center | 15-16 | 15-16 |
| loc-011 | Kyoto | 34°59'49.4"N 135°46'51.7"E | 7-8 | 5-6 |
| loc-012 | Kyoto | 34°59'42.4"N 135°47'01.3"E | 7-8 | 5-6 |
| loc-013 | Kyoto | 34°59'39.3"N 135°47'07.8"E | 7-8 | 5-6 |
| loc-014 | Tokio | 35°39'37.8"N 139°42'05.5"E | 15-16 | 15-16 |
| loc-015 | Tokio | Shibuya Nonbei Yokocho | 15-16 | 15-16 |
| loc-016 | Tokio | Hachiko Statue | 15-16 | 15-16 |
| loc-017 | Tokio | Shibuya Hikarie | 15-16 | 15-16 |
| loc-018 | Tokio | 35°39'25.0"N 139°42'03.7"E | 15-16 | 15-16 |
| loc-019 | Tokio | Mag's Park Rooftop Shibuya Crossing | 15-16 | 15-16 |
| loc-020 | Tokio | Shibuya Sky | 15-16 | 15-16 |
| loc-021 | Nara | Mizuya Chaya | 5-6 | 3-4 |
| loc-022 | Nara | 春日大社 二之鳥居 | 5-6 | 3-4 |
| loc-023 | Nara | Kasuga-Taisha | 5-6 | 3-4 |
| loc-024 | Nara | 34°40'52.9"N 135°50'10.8"E | 5-6 | 3-4 |
| loc-025 | Nara | 34°40'53.9"N 135°50'07.7"E | 5-6 | 3-4 |
| loc-026 | Nara | 34°40'46.4"N 135°50'19.7"E | 5-6 | 3-4 |
| loc-027 | Nara | 34°40'49.0"N 135°50'16.5"E | 5-6 | 3-4 |
| loc-028 | Osaka | Sky Lobby | 2 | 2 |
| loc-029 | Kanagawa / Hakone | Sengokuhara Susuki Grass Fields | 13-14 | 13-14 |
| loc-030 | Kanagawa / Hakone | Hakone-Schrein | 13-14 | 13-14 |
| loc-031 | Kanagawa / Hakone | 35°11'59.5"N 139°01'54.8"E | 13-14 | 13-14 |
| loc-032 | Kanagawa / Hakone | Heiwa-no-Torii (Hakone Shrine) | 13-14 | 13-14 |
| loc-033 | Yamanashi / Fuji | Oshino Hakkai | 12-13 | 11-12 |
| loc-034 | Yamanashi / Fuji | 35°27'38.2"N 138°49'58.9"E | 12-13 | 11-12 |
| loc-035 | Yamanashi / Fuji | 北浜荘 | 12-13 | 11-12 |
| loc-036 | Yamanashi / Fuji | 35°30'51.7"N 138°44'06.7"E | 12-13 | 11-12 |
| loc-037 | Yamanashi / Fuji | Saiko Iyashi-no-Sato Nemba | 12-13 | 11-12 |
| loc-038 | Yamanashi / Fuji | Saiko Nenba-hama | 12-13 | 11-12 |
| loc-039 | Yamanashi / Fuji | Momiji Tunnel | 12-13 | 11-12 |
| loc-040 | Yamanashi / Fuji | Lake Kawaguchi Maple Corridor | 12-13 | 11-12 |
| loc-041 | Yamanashi / Fuji | 浅間日月神社 | 12-13 | 11-12 |
| loc-042 | Yamanashi / Fuji | Oishijitsugetsu Shrine | 12-13 | 11-12 |
| loc-043 | Yamanashi / Fuji | Mount Fuji Distant Worship Site / Tenku no Torii | 12-13 | 11-12 |
| loc-044 | Shizuoka | Shiraito Falls Observation Deck | 13 / optional | 12 / optional |
| loc-045 | Shizuoka | Shiraito-Wasserfall | 13 / optional | 12 / optional |
| loc-046 | Yamanashi / Fuji | Tatego-Hama Beach | 12-13 | 11-12 |
| loc-047 | Yamanashi / Fuji | Pin bei Shimoyoshida 3-chōme-12 | 12-13 | 11-12 |
| loc-048 | Aichi | Ghibli Park | 11 | 9 |
| loc-049 | Kagawa / Teshima | Teshima Art Museum | 3 | ausgeschlossen |
| loc-050 | Gifu | Monet's Pond | 10 | 8 |
| loc-051 | Tokio | TORAYA Akasaka Main Store | 15-16 | 15-16 |
| loc-052 | Tokio | Musashino Place | 15-16 | 15-16 |
| loc-053 | Tokio | 21_21 Design Sight | 15-16 | 15-16 |
| loc-054 | Tokio | Arimaston Bldg. | 15-16 | 15-16 |
| loc-055 | Tokio | OAK BLDG II | 15-16 | 15-16 |
| loc-056 | Tokio | Shizuoka Press & Broadcasting Centre | 15-16 | 15-16 |
| loc-057 | Tokio | DIOR Matsuya Ginza Store | 15-16 | 15-16 |
| loc-058 | Tokio | Hermès Ginza | 15-16 | 15-16 |
| loc-059 | Tokio | ISABEL MARANT AOYAMA | 15-16 | 15-16 |
| loc-060 | Tokio | Nishi-Sando Public Toilets | 15-16 | 15-16 |
| loc-061 | Tokio | Ebisu Park Toilets | 15-16 | 15-16 |
| loc-062 | Tokio | House of Kunio Maekawa | 15-16 | 15-16 |
| loc-063 | Tokio | The National Art Center, Tokyo | 15-16 | 15-16 |
| loc-064 | Tokio | Tokyo Metropolitan Government Building | 15-16 | 15-16 |
| loc-065 | Tokio | Moriyama house | 15-16 | 15-16 |
| loc-066 | Kyoto | Giōji Temple | 7-8 | 5-6 |
| loc-067 | Tokio | Nittele Tower | 15-16 | 15-16 |
| loc-068 | Tokio | Yatai Rāmen Shunya Chan | 15-16 | 15-16 |
| loc-069 | Kanagawa | Yokohama Chinatown | 14 | 14 |
| loc-070 | Tokio | Used camera BOX | 15-16 | 15-16 |
| loc-071 | Yamanashi / Fuji | Hottarakashi Onsen | 12-13 | 11-12 |
| loc-072 | Tokio | Hasunuma Onsen | 15-16 | 15-16 |
| loc-073 | Kyoto | AEON MALL KYOTO | 7-8 | 5-6 |
| loc-074 | Kanagawa | Kamakura | 14 | 14 |
| loc-075 | Kyoto / Ine | Ine Fishing Village | 9 | 7 |
| loc-076 | Kyoto | Men-ya Inoichi | 7-8 | 5-6 |
| loc-077 | Kyoto | Men-ya Inoichi Hanare | 7-8 | 5-6 |
| loc-078 | Kyoto | Adashino Nenbutsuji Temple | 7-8 | 5-6 |
| loc-079 | Kyoto | Nanzen-ji | 7-8 | 5-6 |
| loc-080 | Kyoto | Daigo-ji | 7-8 | 5-6 |
| loc-081 | Kyoto | Higashiyama-ku | 7-8 | 5-6 |
| loc-082 | Tokio | Kichijōji Petit Mura | 15-16 | 15-16 |
| loc-083 | Kyoto | Tenjuan | 7-8 | 5-6 |
| loc-084 | Tokio | 椎名町駅北口（バス） | 15-16 | 15-16 |
| loc-085 | Tokio | Sensō-ji Temple | 15-16 | 15-16 |
| loc-086 | Tokio | Tokyo City Flea Market | 15-16 | 15-16 |
| loc-087 | Tokio | Asakusa | 15-16 | 15-16 |
| loc-088 | Tokio | Fish Market Tsukiji Outer Market | 15-16 | 15-16 |
| loc-089 | Tokio | Shiseido Gallery | 15-16 | 15-16 |
| loc-090 | Tokio | Kyu Asakura House | 15-16 | 15-16 |
| loc-091 | Tokio | Ginza Kagari - Soba | 15-16 | 15-16 |
| loc-092 | Tokio | Kaiserpalast Tokio | 15-16 | 15-16 |
| loc-093 | Tokio | Ginza | 15-16 | 15-16 |
| loc-094 | Tokio | Asakusa-Schrein | 15-16 | 15-16 |
| loc-095 | Tokio | Shibuya | 15-16 | 15-16 |
| loc-096 | Tokio | Shinjuku Golden-Gai | 15-16 | 15-16 |
| loc-097 | Tokio | Fuglen Tokyo | 15-16 | 15-16 |
| loc-098 | Tokio | Ueno-Park | 15-16 | 15-16 |
| loc-099 | Tokio | Omoide Yokocho Memory Lane | 15-16 | 15-16 |
| loc-100 | Tokio | Shinjuku | 15-16 | 15-16 |
| loc-101 | Tokio | Ghibli-Museum | 15-16 | 15-16 |
| loc-102 | Yamanashi / Fuji | Fuji-Honcho Main Street | 12-13 | 11-12 |
| loc-103 | Yamanashi / Fuji | Yamanaka-See | 12-13 | 11-12 |
| loc-104 | Tokio | Inokashira-Park | 15-16 | 15-16 |
| loc-105 | Yamanashi / Shizuoka | Fuji (Berggipfel) | nur Sichtmotiv | nur Sichtmotiv |
| loc-106 | Yamanashi / Fuji | Lawson Fujiyoshida Kamiyoshida | 12-13 | 11-12 |
| loc-107 | Yamanashi / Fuji | Fujiyoshida Retro Shopping Street | 12-13 | 11-12 |
| loc-108 | Yamanashi / Fuji | Chureito Pagoda | 12-13 | 11-12 |
| loc-109 | Yamanashi / Fuji | Honcho 2-chome Shopping District | 12-13 | 11-12 |
| loc-110 | Yamanashi / Fuji | Kawaguchi-See | 12-13 | 11-12 |
| loc-111 | Yamanashi / Fuji | Dekasan | 12-13 | 11-12 |
| loc-112 | Osaka | Marugame Seimen Abeno Q's Mall | 2 | 2 |
| loc-113 | Gifu | Gifu | 10 | 8 |
| loc-114 | Wakayama | Wakayama | 4 | ausgeschlossen |
| loc-115 | Osaka | Namba Yasaka-Schrein | 2 | 2 |
| loc-116 | Osaka | Namba | 2 | 2 |
| loc-117 | Osaka | SAKImoto bakery 大阪初號本店 | 2 | 2 |
| loc-118 | Osaka | Dotonbori | 2 | 2 |
| loc-119 | Osaka | nöjd ICE CREAM | 2 | 2 |
| loc-120 | Osaka | 一番手 お初天神店 | 2 | 2 |
| loc-121 | Osaka | Universal Studios Japan | Tag 2 / kompletter Tausch | Tag 2 / kompletter Tausch |
| loc-122 | Osaka | Umeda Sky Building | 2 | 2 |
| loc-123 | Osaka | Kaiyūkan | 2 | 2 |
| loc-124 | Osaka | Umekita Park | 2 | 2 |
| loc-125 | Kyoto | Fushimi Inari-Taisha | 7-8 | 5-6 |
| loc-126 | Kyoto | お好み焼き・焼きそば 二代目ぼん太 | 7-8 | 5-6 |
| loc-127 | Kyoto | Mochi mochi | 7-8 | 5-6 |
| loc-128 | Kyoto | Kiyomizu-dera | 7-8 | 5-6 |
| loc-129 | Kyoto | Pizza Strada Kyoto | 7-8 | 5-6 |
| loc-130 | Kyoto | Kennin-ji | 7-8 | 5-6 |
| loc-131 | Kyoto | Yasaka | 7-8 | 5-6 |
| loc-132 | Kyoto | Gion Duck Rice | 7-8 | 5-6 |
| loc-133 | Kyoto | Hōkan-ji Temple (Yasaka Pagoda) | 7-8 | 5-6 |
| loc-134 | Hyogo | Kinosaki Onsen | 9 | 7 |
| loc-135 | Osaka | Katsuō-ji | Review nahe Osaka | Review nahe Osaka |
| loc-136 | Kyoto | Nishiki-Markt | 7-8 | 5-6 |
| loc-137 | Wakayama | Nachi-Wasserfall | 4 | ausgeschlossen |
| loc-138 | Yamanashi / Fuji | Nishiura Street | 12-13 | 11-12 |

## Seed integrity rules

- A test must assert exactly 138 initial records.
- Preserve the exact source name, including Japanese text and coordinate strings.
- Generate a Google Maps search URL for each seed entry when no stable direct URL is known.
- Coordinate-only names must be parsed into latitude/longitude without a Places Text Search request.
- Keep source order as `sourceOrder`.
- Region values above are initial planning regions and may be enriched with prefecture/city fields, but never overwritten silently.
- Duplicate candidates must be reviewed before merging.
- A sync may enrich a record with Google Place ID, coordinates, address, opening hours and category.
- Upstream deletion marks a record; it does not delete it.
- Manual completion, notes, priority and day locks survive every seed or sync update.
- The website must show all locations even when the active itinerary cannot fit them.

## Definition of done

The app is not done until it can show today's plan in Tokyo time, switch variants without losing progress, render the real route, display all transport segments, persist offline progress, expose all 138 places, and honestly explain the state of Google-list synchronization.
