import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AIRPORT_DEADLINE, FLIGHTS, VARIANTS, type VariantId } from "../data/itinerary";
import { planFor, type EffectiveDay } from "../lib/plan";
import {
  useAppState, setProgress, setArrivalTime, setDayOrder, clearDayOrder,
  setDayStart, addDayBreak, setDayBreakMin, removeDayBreak,
} from "../lib/store";
import {
  dayStats, locationsForDay, resolveLocations, segmentsForDay,
  CATEGORY_GLYPH, googleDirectionsUrl, googleMapsUrl, type ResolvedLocation,
} from "../lib/trip";
import { formatDate, formatMinutes } from "../lib/time";
import { sunTimes } from "../lib/sun";
import { SunArc } from "../components/SunArc";
import { WeatherLine } from "../components/WeatherLine";
import { useWeather } from "../lib/weather";
import { hub } from "../data/hubs";
import { useTokyoNow } from "../lib/useNow";
import { usePosition } from "../lib/position";
import { MODE_NOTE } from "../lib/travel";
import { PositionBanner } from "../components/PositionBanner";
import { useListDrift } from "../lib/listWatch";
import { nearbySuggestions } from "../lib/suggest";
import {
  formatClock, VERDICT_LABEL,
  type DayBlob, type PlannedStop,
} from "../lib/feasibility";
import { breaksFor, dayKey as dayKeyOf, fitDay, orderFor } from "../lib/dayfit";
import { foodPlanForDay } from "../lib/food";
import { Chip, Empty, Progress, SectionTitle, Stress, TransportCard } from "../components/ui";
import { FoodCard } from "../components/FoodCard";
import { LocationSheet } from "../components/LocationSheet";
import { AdvicePanel } from "../components/AdvicePanel";
import { useDayTips, optimizeStatus, type DayInput, type Tip } from "../lib/optimize";
import { formatKm, haversineKm } from "../lib/geo";
import { ReorderList } from "../components/ReorderList";
import { reorderFromNames } from "../lib/dayorder";

export function TodayView({
  onOpenDay, onOpenSync,
}: {
  onOpenDay: (day: number) => void;
  onOpenSync: () => void;
}) {
  const app = useAppState();
  const variant = VARIANTS[app.variantId];
  // Tag und Uhrzeit laufen live mit: die App zeigt immer den heutigen Tag,
  // auch wenn sie über Nacht im Hintergrund lag.
  const { pos, minutes: now } = useTokyoNow();
  const { position: me } = usePosition();
  const drift = useListDrift();
  const [aiReady, setAiReady] = useState(false);
  useEffect(() => { void optimizeStatus().then(setAiReady); }, []);
  const [manualNr, setManualNr] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const effective = useMemo(
    () => planFor(app),
    [app],
  );
  const nr = Math.min(effective.days.length, manualNr ?? pos.day);
  const plan: EffectiveDay = effective.days[nr - 1];
  const day = plan.blockId;

  const all = useMemo(() => resolveLocations(app, effective), [app, effective]);
  const goals = locationsForDay(all, day);
  // Vom Nutzer festgelegte Reihenfolge für genau diesen Tag (falls vorhanden).
  const manualOrder = orderFor(app, app.variantId, day);
  const manual = Array.isArray(manualOrder) && manualOrder.length > 0;
  const breaks = breaksFor(app, app.variantId, day);
  // Weg und Aufenthalt werden echt gerechnet, statt alle Ziele auf den Tag zu kippen.
  // Über `fitDay`, damit dieser Tag exakt so gerechnet wird wie in Reiseansicht,
  // Vorschlägen und Bilanz.
  const fit = useMemo(() => fitDay(all, app, app.variantId, plan), [all, app, plan]);
  const stopIds = fit.stops.map((s) => s.location.id);
  // Live-Verortung im Tagesablauf: nur am echten heutigen Tag. Das Ziel, dessen
  // Zeitfenster gerade läuft, sonst das nächste noch kommende, wird markiert.
  const liveDay = pos.phase === "during" && nr === pos.day;
  const currentStopId = useMemo(() => {
    if (!liveDay) return null;
    const active = fit.stops.find((s) => now >= s.arrive && now < s.depart);
    if (active) return active.location.id;
    return fit.stops.find((s) => now < s.arrive)?.location.id ?? null;
  }, [liveDay, fit.stops, now]);
  const stats = dayStats(all, app.variantId, day);
  const segments = segmentsForDay(app.variantId, day);
  const food = foodPlanForDay(app.variantId, day);
  /**
   * Sonnenzeiten für den Ort, an dem man an diesem Tag wirklich ist. Die
   * Unterkunft ist der beste verfügbare Anhaltspunkt; fehlt sie, das erste
   * Ziel des Tages. Zwischen Osaka und Tokio liegen rund 17 Minuten.
   */
  /**
   * Bezugspunkt für Sonne und Wetter: die Unterkunft des Tages. Fällt sie aus
   * (Abflugtag), ist Tokio die richtige Annahme — dort beginnt und endet die
   * Reise. Beide Angaben teilen sich diesen Punkt, damit sie nicht von
   * verschiedenen Orten reden.
   */
  const sunAt = useMemo(
    () => hub(plan.overnight ?? "") ?? { lat: 35.68, lng: 139.69 },
    [plan.overnight],
  );
  const weather = useWeather(plan.date, sunAt.lat, sunAt.lng);

  const sun = useMemo(
    () => sunTimes(plan.date, sunAt.lat, sunAt.lng),
    [plan.date, sunAt],
  );
  const totalDays = effective.days.length;

  const origin = me ?? (() => {
    const pts = goals.filter((g) => g.lat !== null);
    if (pts.length === 0) return null;
    return { lat: pts[0].lat!, lng: pts[0].lng! };
  })();

  const suggestions = useMemo(
    () => nearbySuggestions(all, day, origin, now, plan.date),
    [all, day, origin, now, plan.date],
  );

  // Was die KI zum Tag sagt. Wird nur auf Tippen geholt, siehe optimize.ts.
  const dayInput: DayInput = {
    nr, date: plan.date, title: plan.title, region: plan.region,
    overnight: plan.overnight,
    transportMin: fit.transportMin,
    availableMin: fit.availableMin,
    usedMin: fit.usedMin,
    stops: fit.stops.map((st) => ({
      name: st.location.name,
      category: st.location.category,
      durationMin: st.location.durationMin,
      arrive: formatClock(st.arrive),
    })),
    overflow: fit.overflow.map((l) => l.name),
  };
  const dayTips = useDayTips(dayInput, aiReady);

  const selectedLoc = selected ? all.find((l) => l.id === selected) ?? null : null;

  // In den Handbetrieb wechseln: aktuelle (berechnete) Reihenfolge einfrieren,
  // ab jetzt bestimmt der Nutzer die Folge selbst.
  function enterManual() { setDayOrder(app.variantId, day, stopIds); }
  function backToAuto() { clearDayOrder(app.variantId, day); }

  // Einen KI-Vorschlag anwenden: die genannten Orte in die empfohlene Folge
  // bringen und den Tag damit auf Handbetrieb setzen.
  function applyTip(tip: Tip) {
    if (!tip.apply || tip.apply.length < 2) return;
    const nameToId = new Map(
      fit.stops.map((s) => [s.location.name.trim().toLowerCase(), s.location.id]),
    );
    const next = reorderFromNames(stopIds, tip.apply, nameToId);
    if (next) setDayOrder(app.variantId, day, next);
  }
  function tipApplicable(tip: Tip): boolean {
    if (!tip.apply || tip.apply.length < 2) return false;
    const nameToId = new Map(
      fit.stops.map((s) => [s.location.name.trim().toLowerCase(), s.location.id]),
    );
    const next = reorderFromNames(stopIds, tip.apply, nameToId);
    return next !== null && next.join("|") !== stopIds.join("|");
  }

  const skippedGoals = goals.filter((g) => g.state === "skipped");

  return (
    <div className="page">
      <DayNav
        days={effective.days.map((d) => ({ nr: d.nr, blockId: d.blockId }))}
        current={nr}
        today={pos.phase === "during" ? pos.day : null}
        onPick={(pickedNr) => setManualNr(pickedNr)}
        onToday={() => setManualNr(null)}
        onMap={() => onOpenDay(day)}
      />

      {pos.phase === "before" && manualNr === null && (
        <div className="hero">
          <div className="hero__sun" aria-hidden />
          <div className="eyebrow">Noch nicht losgegangen</div>
          <h1 className="h1">Noch {pos.daysUntil} {pos.daysUntil === 1 ? "Tag" : "Tage"}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Abflug am 20. Oktober 2026. Unten steht schon Tag 1.
          </p>
        </div>
      )}

      {pos.phase === "after" && manualNr === null && (
        <div className="hero">
          <div className="hero__sun" aria-hidden />
          <div className="eyebrow">Reise-Rückblick</div>
          <h1 className="h1">{totalDays} Tage Japan</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {all.filter((l) => l.state === "done").length} von {all.length} Orten abgehakt.
            Du kannst weiterhin jeden Tag durchblättern.
          </p>
        </div>
      )}

      <div className="between" style={{ marginTop: 16 }}>
        <div className="eyebrow">
          Tag {String(nr).padStart(2, "0")} / {totalDays} · {variant.name}
        </div>
        <Stress level={plan.stress} />
      </div>

      <h1 className="h1">{plan.title}</h1>
      <p className="muted" style={{ margin: "2px 0 10px" }}>{plan.subtitle}</p>

      <div className="card card--accent">
        <div className="between">
          <div className="stack">
            <strong>{formatDate(plan.date)}</strong>
            <span className="dim">{plan.region}</span>
          </div>
          <div className="stack" style={{ textAlign: "right" }}>
            <strong>{plan.isDeparture ? `Flug ${FLIGHTS.inbound.departTime}` : plan.overnightLabel}</strong>
            <span className="dim">{plan.isDeparture ? "Abflug" : "Übernachtung"}</span>
          </div>
        </div>

        <div className="food__meta" style={{ marginTop: 10 }}>
          <WeatherLine state={weather} />
          {stats.transportMinutes > 0 && (
            <Chip tone="indigo">Transport ca. {formatMinutes(stats.transportMinutes)}</Chip>
          )}
        </div>

        {/* Der Sonnenverlauf steht bewusst weit oben: Er entscheidet, was von
            den offenen Zielen heute überhaupt noch bei Licht geht. */}
        <SunArc sun={sun} nowMin={now} live={liveDay} />

        <div style={{ marginTop: 12 }}>
          <div className="between" style={{ marginBottom: 5 }}>
            <span className="dim">{stats.done} von {stats.total} erledigt</span>
            <span className="dim">{stats.open} offen · ca. {formatMinutes(stats.openMinutes)}</span>
          </div>
          <Progress done={stats.done} total={stats.total} />
        </div>

        {plan.notes.map((n, i) => (
          <p key={i} className="dim" style={{ margin: "9px 0 0" }}>› {n}</p>
        ))}
      </div>

      {plan.foldedFrom.length > 0 && (
        <div className="card card--flat">
          <div className="eyebrow" style={{ color: "var(--ink-3)" }}>Verdichteter Tag</div>
          <p className="muted" style={{ margin: "5px 0 0" }}>
            Dieser Tag hat die Ziele des gestrichenen Tages mit übernommen.
            Der Plan ist dadurch voller als ursprünglich gedacht.
          </p>
        </div>
      )}

      {plan.isDeparture && (
        <div className="card">
          <div className="eyebrow">Abflug</div>
          <p className="muted" style={{ margin: "5px 0 0" }}>
            {FLIGHTS.inbound.from} → {FLIGHTS.inbound.to}, Abflug {FLIGHTS.inbound.departTime}.
            Spätestens {AIRPORT_DEADLINE} am Flughafen sein.
          </p>
          <p className="dim" style={{ margin: "8px 0 0" }}>
            Ankunft Wien {FLIGHTS.inbound.arriveTime} am Folgetag, {FLIGHTS.inbound.stops} Stopp.
          </p>
        </div>
      )}

      {nr === 1 && (
        <div className="card">
          <div className="eyebrow">Ankunft</div>
          <p className="muted" style={{ margin: "5px 0 9px" }}>
            {FLIGHTS.outbound.from} → {FLIGHTS.outbound.to}, Landung {FLIGHTS.outbound.arriveTime} laut Buchung.
            Weicht sie ab, korrigier sie hier — der Anschluss wird neu bewertet.
          </p>
          <div className="row">
            <input
              type="time"
              aria-label="Tatsaechliche Landezeit in Tokio"
              value={app.arrivalTime ?? ""}
              onChange={(e) => setArrivalTime(e.target.value || null)}
            />
          </div>
          {app.arrivalTime && (
            <p className="dim" style={{ margin: "9px 0 0" }}>
              {landingVerdict(app.arrivalTime)}
            </p>
          )}
        </div>
      )}

      {drift.delta !== 0 && (
        <button className="notice" onClick={onOpenSync}>
          <span className="notice__count">
            {drift.delta > 0 ? `+${drift.delta}` : drift.delta}
          </span>
          <span className="grow">
            <strong style={{ fontSize: 14.5, display: "block" }}>
              Eure Google-Liste hat sich geändert
            </strong>
            <span className="dim">
              Jetzt {drift.count} Orte
              {drift.updatedAt &&
                ` · zuletzt ${new Date(drift.updatedAt).toLocaleDateString("de-DE")}`}
              . Tippen zum Übernehmen.
            </span>
          </span>
        </button>
      )}

      {!me && <PositionBanner />}

      <SectionTitle
        action={
          fit.stops.length >= 2 ? (
            manual ? (
              <button className="btn btn--sm btn--ghost" onClick={backToAuto}>Automatisch</button>
            ) : (
              <button className="btn btn--sm" onClick={enterManual}>Reihenfolge ändern</button>
            )
          ) : undefined
        }
      >
        Heute geplant
      </SectionTitle>
      {goals.length === 0 ? (
        <Empty>An diesem Tag steht kein Listenort. Der Tag ist Transport, siehe unten.</Empty>
      ) : (
        <>
          <div className="card card--flat">
            <div className="between">
              <Chip tone={
                fit.verdict === "entspannt" ? "ok"
                : fit.verdict === "machbar" ? "ghost"
                : fit.verdict === "sportlich" ? "warn" : "red"
              }>
                {VERDICT_LABEL[fit.verdict]}
              </Chip>
              <span className="dim">
                {fit.stops.length} von {goals.length} Zielen
              </span>
            </div>
            <div className="budget">
              <div>
                <strong>{formatMinutes(fit.transportMin)}</strong>
                <span>Transport</span>
              </div>
              <div>
                <strong>{formatMinutes(fit.localTravelMin)}</strong>
                <span>{fit.walkMin > 0 ? `Wege, davon ${fit.walkMin} zu Fuß` : "Wege vor Ort"}</span>
              </div>
              <div>
                <strong>{formatMinutes(fit.dwellMin)}</strong>
                <span>Aufenthalt</span>
              </div>
              <div>
                <strong>{formatMinutes(Math.max(0, fit.availableMin - fit.usedMin))}</strong>
                <span>Puffer</span>
              </div>
            </div>
            <div className="between" style={{ marginTop: 10, gap: 8, flexWrap: "wrap" }}>
              <label className="row" style={{ gap: 8, margin: 0 }}>
                <span className="dim">Losgeh-Zeit</span>
                <input
                  type="time"
                  className="time-inline"
                  aria-label="Uhrzeit, zu der du an diesem Tag losgehst"
                  value={app.dayStart?.[dayKeyOf(app.variantId, day)] ?? ""}
                  onChange={(e) => setDayStart(app.variantId, day, e.target.value || null)}
                  style={{ marginBottom: 0 }}
                />
              </label>
              {app.dayStart?.[dayKeyOf(app.variantId, day)] ? (
                <button className="btn btn--sm btn--ghost" onClick={() => setDayStart(app.variantId, day, null)}>
                  Automatisch
                </button>
              ) : (
                <span className="dim">Standard ab {formatClock(fit.windowStart)}</span>
              )}
            </div>
            <p className="dim" style={{ margin: "8px 0 0" }}>
              Fenster {formatClock(fit.windowStart)}–{formatClock(fit.windowEnd)}
              {plan.isDeparture && " (Abflugtag)"}
              {nr === 1 && " (nach der Landung)"}
              {fit.breakMin > 0 && ` · ${formatMinutes(fit.breakMin)} Pause`}
              . {MODE_NOTE[fit.mode]} Dauer je Ziel lässt sich im Ort anpassen.
            </p>
          </div>

          {manual ? (
            <>
              <p className="dim reorder-hint" style={{ margin: "0 0 6px" }}>
                <span aria-hidden>↕</span>
                <span>Von Hand sortiert — mit ▲▼ verschieben. Zeiten rechnen sich neu.</span>
              </p>
              <div className="card">
                <ReorderList
                  ids={stopIds}
                  onCommit={(ids) => setDayOrder(app.variantId, day, ids)}
                  renderRow={(id, controls) => {
                    const st = fit.stops.find((s) => s.location.id === id);
                    if (!st) return null;
                    return (
                      <>
                        <GoalRow
                          loc={st.location}
                          handle={controls}
                          onOpen={() => setSelected(id)}
                          distanceKm={detour(st.location, origin)}
                          clock={`${formatClock(st.arrive)}–${formatClock(st.depart)}`}
                          afterDark={st.afterDark}
                          isNow={st.location.id === currentStopId}
                        />
                        <PauseRow variantId={app.variantId} day={day} stopIds={[st.location.id]} breaks={breaks} />
                      </>
                    );
                  }}
                />
              </div>
            </>
          ) : (
            <div className="card">
              {groupStops(fit.stops, fit.blobs).map((row) =>
                row.kind === "blob" ? (
                  <div key={row.blob.id}>
                    <BlobBlock
                      blob={row.blob}
                      stops={row.stops}
                      onOpen={setSelected}
                      origin={origin}
                      currentStopId={currentStopId}
                    />
                    <PauseRow variantId={app.variantId} day={day} stopIds={row.blob.memberIds} breaks={breaks} />
                  </div>
                ) : (
                  <div key={row.stop.location.id}>
                    {row.stop.travelMin > 0 && (
                      <div className="leg">
                        <span className="leg__line" aria-hidden />
                        {formatMinutes(row.stop.travelMin)} Weg
                      </div>
                    )}
                    <GoalRow
                      loc={row.stop.location}
                      onOpen={() => setSelected(row.stop.location.id)}
                      distanceKm={detour(row.stop.location, origin)}
                      clock={`${formatClock(row.stop.arrive)}–${formatClock(row.stop.depart)}`}
                      afterDark={row.stop.afterDark}
                      isNow={row.stop.location.id === currentStopId}
                    />
                    <PauseRow variantId={app.variantId} day={day} stopIds={[row.stop.location.id]} breaks={breaks} />
                  </div>
                ),
              )}
            </div>
          )}

          {skippedGoals.length > 0 && (
            <>
              <SectionTitle>Übersprungen</SectionTitle>
              <div className="card card--flat">
                <p className="dim" style={{ marginTop: 0 }}>
                  {skippedGoals.length === 1 ? "Ein Ziel ist" : `${skippedGoals.length} Ziele sind`}{" "}
                  übersprungen. Sie sind nicht gelöscht — mit „Zurück" kommen sie wieder in den Plan.
                </p>
                {skippedGoals.map((l) => (
                  <GoalRow
                    key={l.id}
                    loc={l}
                    onOpen={() => setSelected(l.id)}
                    distanceKm={detour(l, origin)}
                  />
                ))}
              </div>
            </>
          )}

          {fit.overflow.length > 0 && (
            <>
              <SectionTitle>Passt heute nicht mehr</SectionTitle>
              {fit.overflow.some((l) => l.priority === "must") && <AdvicePanel compact />}
              <div className="card card--flat">
                <p className="dim" style={{ marginTop: 0 }}>
                  {fit.overflow.length} Ziele bleiben übrig. Sie verschwinden nicht — hak
                  etwas ab, überspring es oder leg sie im Ort-Sheet auf einen anderen Tag.
                </p>
                {fit.overflow.map((l) => (
                  <GoalRow
                    key={l.id}
                    loc={l}
                    onOpen={() => setSelected(l.id)}
                    distanceKm={detour(l, origin)}
                    muted
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      {aiReady && fit.stops.length > 0 && (
        <>
          <SectionTitle
            action={
              <button className="btn btn--sm" disabled={dayTips.busy} onClick={dayTips.load}>
                {dayTips.busy ? "Prüfe …" : dayTips.tips ? "Neu prüfen" : "Tag prüfen lassen"}
              </button>
            }
          >
            Was noch besser ginge
          </SectionTitle>

          {dayTips.error && <p className="dim">{dayTips.error}</p>}

          {dayTips.tips === null ? (
            <p className="dim">
              Die KI schaut sich Reihenfolge, Licht und Andrang an — das kann eine
              Rechnung nicht wissen.
            </p>
          ) : dayTips.tips.length === 0 ? (
            <div className="card card--flat">
              <p className="dim" style={{ margin: 0 }}>Am Ablauf gibt es nichts auszusetzen.</p>
            </div>
          ) : (
            dayTips.tips.map((t, i) => (
              <TipCard
                key={i}
                tip={t}
                applicable={tipApplicable(t)}
                onApply={() => applyTip(t)}
              />
            ))
          )}
        </>
      )}

      <SectionTitle>Essen heute</SectionTitle>
      {food ? (
        <>
          {food.anchors.map((s) => (
            <FoodCard key={s.id} spot={s} role="anchor" detourKm={detour(s, origin)} />
          ))}
          {food.backups.map((s) => (
            <FoodCard key={s.id} spot={s} role="backup" detourKm={detour(s, origin)} />
          ))}
          <div className="card card--flat">
            <div className="eyebrow" style={{ color: "var(--ink-3)" }}>Operative Notlösung</div>
            <p className="muted" style={{ margin: "5px 0 0" }}>{food.fallback}</p>
            {food.notes.map((n, i) => (
              <p key={i} className="dim" style={{ margin: "8px 0 0" }}>{n}</p>
            ))}
          </div>
        </>
      ) : (
        <Empty>Für diesen Tag ist kein Food-Plan hinterlegt.</Empty>
      )}

      <SectionTitle>Transport</SectionTitle>
      {segments.length === 0
        ? <Empty>Heute keine geplanten Transportabschnitte.</Empty>
        : segments.map((s) => <TransportCard key={s.id} segment={s} />)}

      <SectionTitle>Heute noch machbar</SectionTitle>
      <PositionBanner />

      {suggestions.length === 0 ? (
        <Empty>Im Umkreis liegt gerade nichts Offenes aus eurer Liste.</Empty>
      ) : (
        <div className="card">
          {suggestions.map((s) => (
            <div key={s.location.id} className="goal">
              <span className="seal seal--sm seal--muted" aria-hidden>
                {CATEGORY_GLYPH[s.location.category]}
              </span>
              <div className="grow">
                <div className="goal__name">{s.location.name}</div>
                <div className="food__meta">
                  <Chip tone={me ? "indigo" : "ghost"}>
                    {formatKm(s.distanceKm)}{me ? " von dir" : ""}
                  </Chip>
                  <Chip tone="ghost">+{formatMinutes(s.extraMinutes)}</Chip>
                  {!s.fitsBeforeDark && <Chip tone="warn">Wird zu dunkel</Chip>}
                  <Chip tone="ghost">Öffnungstag prüfen</Chip>
                </div>
                <p className="dim" style={{ margin: "6px 0 0" }}>{s.reasons.join(" · ")}</p>
                <div className="goal__actions">
                  <button className="btn btn--sm" onClick={() => setSelected(s.location.id)}>Details</button>
                  <a className="btn btn--sm btn--ghost" href={googleDirectionsUrl(s.location)} target="_blank" rel="noreferrer">
                    Route
                  </a>
                </div>
              </div>
            </div>
          ))}
          <p className="dim" style={{ marginBottom: 0 }}>
            Vorschläge werden nicht automatisch in den festen Plan geschrieben.
          </p>
        </div>
      )}

      {selectedLoc && (
        <LocationSheet
          loc={selectedLoc}
          variantId={app.variantId}
          distanceKm={detour(selectedLoc, origin)}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

/**
 * Tag-Wechsel und Kartensprung ganz oben — das erste, was man auf „Heute" sieht.
 * Der aktive Tag ist rot, der reale Kalendertag trägt einen Punkt. Die Leiste
 * scrollt den aktiven Tag selbst ins Bild, damit Tag 12 nicht außer Sicht liegt.
 */
function DayNav({
  days, current, today, onPick, onToday, onMap,
}: {
  days: Array<{ nr: number; blockId: number }>;
  current: number;
  today: number | null;
  onPick: (nr: number) => void;
  onToday: () => void;
  onMap: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(`[data-daynr="${current}"]`);
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [current]);

  return (
    <div className="daynav">
      <button
        className="daynav__arrow"
        aria-label="Vorheriger Tag"
        disabled={current <= 1}
        onClick={() => onPick(current - 1)}
      >
        ‹
      </button>
      <div className="daynav__days" ref={strip}>
        {days.map((d) => (
          <button
            key={d.blockId}
            data-daynr={d.nr}
            className={`daynav__day${d.nr === current ? " daynav__day--on" : ""}`}
            aria-current={d.nr === current ? "true" : undefined}
            onClick={() => onPick(d.nr)}
          >
            {d.nr}
            {today === d.nr && <span className="daynav__today" aria-label="heute" />}
          </button>
        ))}
      </div>
      <button
        className="daynav__arrow"
        aria-label="Nächster Tag"
        disabled={current >= days.length}
        onClick={() => onPick(current + 1)}
      >
        ›
      </button>
      {today !== null && current !== today && (
        <button className="btn btn--sm btn--ghost daynav__btn" onClick={onToday}>Heute</button>
      )}
      <button className="btn btn--sm daynav__btn" onClick={onMap} aria-label="Diesen Tag auf der Karte">
        Karte
      </button>
    </div>
  );
}

function detour(
  s: { lat: number | null; lng: number | null },
  origin: { lat: number; lng: number } | null,
): number | null {
  if (!origin || s.lat === null || s.lng === null) return null;
  return haversineKm(origin.lat, origin.lng, s.lat, s.lng);
}

export function landingVerdict(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const min = h * 60 + m;
  // Immigration + Gepäck ca. 75 min, HND->Shinagawa ca. 35 min,
  // letzter praktikabler Nozomi ab Shinagawa gegen 21:00.
  const atShinagawa = min + 75 + 35;
  if (atShinagawa <= 20 * 60 + 50) {
    return `Ankunft Shinagawa rechnerisch ${fmt(atShinagawa)}. Der letzte praktikable Nozomi ist realistisch erreichbar.`;
  }
  if (atShinagawa <= 22 * 60) {
    return `Ankunft Shinagawa rechnerisch ${fmt(atShinagawa)}. Zu knapp für den Nozomi. Nachtbus prüfen.`;
  }
  return `Ankunft Shinagawa rechnerisch ${fmt(atShinagawa)}. Sicherheitsnacht am HND ist die ehrlichere Option.`;
}

function fmt(min: number): string {
  return `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function GoalRow({
  loc, onOpen, distanceKm, clock, afterDark, muted, handle, isNow,
}: {
  loc: ResolvedLocation;
  onOpen: () => void;
  distanceKm?: number | null;
  /** berechnetes Zeitfenster, z. B. "09:20–10:05" */
  clock?: string;
  afterDark?: boolean;
  muted?: boolean;
  /** Ziehgriff zum Umsortieren, nur im Handbetrieb */
  handle?: ReactNode;
  /** Dieses Ziel läuft laut Uhrzeit gerade — Live-Markierung am heutigen Tag. */
  isNow?: boolean;
}) {
  const cls =
    (loc.state === "done" ? "goal goal--done"
    : loc.state === "skipped" ? "goal goal--skipped"
    : muted ? "goal goal--muted"
    : "goal") + (isNow ? " goal--now" : "");
  return (
    <div className={cls}>
      {handle}
      <button
        className={`seal${loc.state === "done" ? " seal--done" : ""}${loc.state === "skipped" ? " seal--muted" : ""}`}
        onClick={() => setProgress(loc.id, { state: loc.state === "done" ? "planned" : "done" })}
        aria-label={loc.state === "done" ? `${loc.name} wieder öffnen` : `${loc.name} als erledigt markieren`}
        style={{ cursor: "pointer" }}
      >
        {loc.state === "done" ? "✓" : CATEGORY_GLYPH[loc.category]}
      </button>
      <div className="grow">
        <button className="goal__name" onClick={onOpen}>
          {loc.name}
        </button>
        <div className="food__meta">
          {afterDark && <Chip tone="warn">Dann schon dunkel</Chip>}
          {loc.state === "next" && <Chip tone="red">Als Nächstes</Chip>}
          {loc.state === "skipped" && <Chip tone="ghost">Übersprungen</Chip>}
          {loc.priority === "must" && loc.state === "planned" && <Chip tone="pink">Muss</Chip>}
          {loc.priority === "optional" && <Chip tone="ghost">Optional</Chip>}
          {loc.locked && <Chip tone="indigo">Manuell</Chip>}
          <Chip tone="ghost">{loc.durationMin} min</Chip>
          {typeof distanceKm === "number" && <Chip tone="ghost">{formatKm(distanceKm)}</Chip>}
        </div>
        {clock && (
          <div className={`stamp${isNow ? " stamp--now" : ""}`}>
            {isNow && <span className="stamp__dot" aria-hidden />}
            {clock}{isNow && " · jetzt hier"}
          </div>
        )}
        {loc.hint && <p className="dim" style={{ margin: "6px 0 0" }}>{loc.hint}</p>}
        {loc.note && <p className="dim" style={{ margin: "4px 0 0" }}>✎ {loc.note}</p>}
        <div className="goal__actions">
          <button className="btn btn--sm btn--ghost"
            onClick={() => setProgress(loc.id, { state: loc.state === "skipped" ? "planned" : "skipped" })}>
            {loc.state === "skipped" ? "Zurück" : "Überspringen"}
          </button>
          <a className="btn btn--sm btn--ghost" href={googleMapsUrl(loc)} target="_blank" rel="noreferrer">Maps</a>
        </div>
      </div>
    </div>
  );
}

/**
 * Pausen hinter einem Ziel: bereits eingetragene Pausen mit Länge und ein
 * "+ Pause"-Knopf, um eine neue anzuhängen. Die Pause verschiebt alle
 * folgenden Uhrzeiten und geht in die Tagesrechnung ein.
 */
function PauseRow({
  variantId, day, stopIds, breaks,
}: {
  variantId: VariantId;
  day: number;
  /**
   * Alle Ziele, für die diese Zeile zuständig ist. Bei einem Blob sind das alle
   * Mitglieder: Eine Pause hing früher fest am damals letzten Mitglied — änderte
   * sich die Gruppe, verschob die Pause weiterhin die Uhrzeiten, war aber
   * nirgends mehr zu sehen und nicht mehr zu löschen.
   */
  stopIds: readonly string[];
  breaks?: ReadonlyArray<{ afterId: string; min: number }>;
}) {
  const owned = new Set(stopIds);
  const items = (breaks ?? [])
    .map((b, i) => ({ ...b, i }))
    .filter((b) => owned.has(b.afterId));
  return (
    <>
      {items.map((b) => (
        <div className="leg leg--pause" key={b.i}>
          <span className="leg__line" aria-hidden />
          <span className="grow">Pause {b.min} min</span>
          <button className="stepper" aria-label="Pause kürzen"
            onClick={() => setDayBreakMin(variantId, day, b.i, Math.max(5, b.min - 15))}>−</button>
          <button className="stepper" aria-label="Pause verlängern"
            onClick={() => setDayBreakMin(variantId, day, b.i, Math.min(240, b.min + 15))}>+</button>
          <button className="stepper stepper--x" aria-label="Pause entfernen"
            onClick={() => removeDayBreak(variantId, day, b.i)}>✕</button>
        </div>
      ))}
      <button className="leg leg--add" onClick={() => addDayBreak(variantId, day, stopIds[stopIds.length - 1], 30)}>
        <span className="leg__line" aria-hidden />
        <span>＋ Pause</span>
      </button>
    </>
  );
}

const TIP_LABEL: Record<string, string> = {
  order: "Reihenfolge",
  timing: "Zeitpunkt",
  swap: "Tauschen",
  warning: "Achtung",
  idea: "Idee",
};

/**
 * Ein KI-Hinweis. Schlägt er eine konkrete Reihenfolge vor (`apply`), lässt er
 * sich anwenden: Ein Tipp bewaffnet den Knopf ("Übernehmen?"), der zweite führt
 * die Änderung aus — ein Doppelklick erledigt beides in einem Zug.
 */
function TipCard({
  tip, applicable, onApply,
}: {
  tip: Tip;
  applicable: boolean;
  onApply: () => void;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function click() {
    if (armed) { clearTimeout(timer.current); setArmed(false); onApply(); return; }
    setArmed(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setArmed(false), 3000);
  }

  const showActions = tip.places.length > 0 || applicable;
  return (
    <div className={`advice${tip.kind === "warning" ? " advice--alert" : ""}`}>
      <div className="eyebrow" style={{ color: tip.kind === "warning" ? undefined : "var(--ink-3)" }}>
        {TIP_LABEL[tip.kind]}
      </div>
      <p className="advice__text" style={{ marginBottom: showActions ? 8 : 0 }}>
        {tip.text}
      </p>
      {tip.places.length > 0 && (
        <div className="food__meta">
          {tip.places.map((pl) => <Chip key={pl} tone="ghost">{pl}</Chip>)}
        </div>
      )}
      {applicable && (
        <button
          className={`btn btn--sm${armed ? " btn--primary" : ""}`}
          style={{ marginTop: 8 }}
          onClick={click}
          onDoubleClick={() => { clearTimeout(timer.current); setArmed(false); onApply(); }}
        >
          {armed ? "Übernehmen?" : "Ändern?"}
        </button>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------
 * Blobs: fußläufige Ortsgruppen als ein Block
 * ------------------------------------------------------------------ */

type StopRow =
  | { kind: "blob"; blob: DayBlob; stops: PlannedStop[] }
  | { kind: "stop"; stop: PlannedStop };

/**
 * Faltet die Halteliste auf das zusammen, was man wirklich als Einheit erlebt.
 * Acht Punkte am Shibuya-Kreuz sind ein Aufenthalt mit acht Stationen, keine
 * acht Anfahrten — und genau so soll die Liste auch aussehen.
 */
export function groupStops(stops: PlannedStop[], blobs: DayBlob[]): StopRow[] {
  const rows: StopRow[] = [];
  for (let i = 0; i < stops.length; ) {
    const blob = blobs.find((b) => b.fromIndex === i);
    if (blob) {
      rows.push({ kind: "blob", blob, stops: stops.slice(blob.fromIndex, blob.toIndex + 1) });
      i = blob.toIndex + 1;
    } else {
      rows.push({ kind: "stop", stop: stops[i] });
      i++;
    }
  }
  return rows;
}

function BlobBlock({
  blob, stops, onOpen, origin, currentStopId,
}: {
  blob: DayBlob;
  stops: PlannedStop[];
  onOpen: (id: string) => void;
  origin: { lat: number; lng: number } | null;
  currentStopId?: string | null;
}) {
  const approach = stops[0]?.travelMin ?? 0;
  return (
    <>
      {approach > 0 && (
        <div className="leg">
          <span className="leg__line" aria-hidden />
          {formatMinutes(approach)} Weg
        </div>
      )}
      <div className="blob">
        <div className="blob__head">
          <span className="blob__title">{blob.label}</span>
          <span className="blob__clock">
            {formatClock(blob.arrive)}–{formatClock(blob.depart)}
          </span>
        </div>
        <div className="blob__meta">
          <span>{stops.length} Ziele zu Fuß</span>
          <span>{blob.walkMin} min Weg dazwischen</span>
          <span>{formatKm(blob.spanKm)} Ausdehnung</span>
          {blob.photoSpots > 0 && <span>{blob.photoSpots} Fotostopps</span>}
        </div>
        {stops.map((s, i) => (
          <div key={s.location.id}>
            {i > 0 && <div className="blob__walk">{s.travelMin} min zu Fuß</div>}
            <GoalRow
              loc={s.location}
              onOpen={() => onOpen(s.location.id)}
              distanceKm={detour(s.location, origin)}
              clock={`${formatClock(s.arrive)}–${formatClock(s.depart)}`}
              afterDark={s.afterDark}
              isNow={s.location.id === currentStopId}
            />
          </div>
        ))}
      </div>
    </>
  );
}
