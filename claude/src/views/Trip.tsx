import { useEffect, useMemo, useState } from "react";
import { FLIGHTS, VARIANTS, type VariantId } from "../data/itinerary";
import { buildPlan, candidateFor, planFor, tradeOf, type EffectiveDay } from "../lib/plan";
import { routeBalance } from "../lib/balance";
import { reviewStatus, tradeFromTip, useRouteReview } from "../lib/review";
import { applyTrade, getState, setDayTrade, setDroppedDay, useAppState } from "../lib/store";
import { dayStats, locationsForDay, resolveLocations, segmentsForDay, MODE_LABEL } from "../lib/trip";
import { foodPlanForDay } from "../lib/food";
import type { Verdict } from "../lib/feasibility";
import { fitDay } from "../lib/dayfit";
import { formatDate, formatMinutes, tripPosition } from "../lib/time";
import { Chip, Empty, SectionTitle, Stress, TransportCard } from "../components/ui";
import { FoodCard } from "../components/FoodCard";
import { AdvicePanel } from "../components/AdvicePanel";
import { LocationSheet } from "../components/LocationSheet";
import { SEED_LOCATIONS } from "../data/locations";

type Filter =
  | "all" | "upcoming" | "travel" | "car" | "shinkansen"
  | "reservation" | "food-unverified" | "conflicts";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "Alle Tage" },
  { id: "upcoming", label: "Kommende" },
  { id: "travel", label: "Fahrtage" },
  { id: "car", label: "Mietwagen" },
  { id: "shinkansen", label: "Shinkansen" },
  { id: "reservation", label: "Reservierung nötig" },
  { id: "food-unverified", label: "Food ungeprüft" },
  { id: "conflicts", label: "Offene Konflikte" },
];

export function TripView() {
  const app = useAppState();
  const variant = VARIANTS[app.variantId];
  const pos = useMemo(() => tripPosition(), []);
  const [filter, setFilter] = useState<Filter>("all");
  const [openDay, setOpenDay] = useState<number | null>(null);

  const plan = useMemo(
    () => planFor(app),
    [app],
  );
  const all = useMemo(() => resolveLocations(app, plan), [app, plan]);

  const days = plan.days.filter((d) => {
    const segs = segmentsForDay(app.variantId, d.blockId);
    const food = foodPlanForDay(app.variantId, d.blockId);
    switch (filter) {
      case "upcoming": return pos.phase === "before" ? true : d.nr >= pos.day;
      case "travel": return segs.some((s) => (s.durationMin ?? 0) >= 45);
      case "car": return segs.some((s) => s.mode === "car");
      case "shinkansen": return segs.some((s) => s.mode === "shinkansen");
      case "reservation": return segs.some((s) => s.reservationRequired && s.bookingState !== "booked");
      case "food-unverified":
        return !!food && [...food.anchors, ...food.backups].some(
          (s) => s.verificationState !== "list-origin",
        );
      case "conflicts": return d.stress >= 4 || segs.some((s) => s.conditional);
      default: return true;
    }
  });

  // Gestrichene Bausteine bleiben an ihrer Position sichtbar, damit klar ist,
  // was die Entscheidung kostet - und damit sie zurücknehmbar bleibt.
  const ghosts = plan.droppedDays
    .map((day) => {
      const block = variant.days.find((d) => d.day === day)!;
      const candidate = plan.candidates.find((c) => c.day === day)!;
      const before = plan.days.filter((d) => d.blockId < day && d.blockId <= 17);
      return {
        day,
        block,
        candidate,
        after: before.length > 0 ? before[before.length - 1].blockId : null,
      };
    })
    .filter((g) => g.after !== null);

  return (
    <div className="page">
      <div className="between" style={{ marginTop: 16 }}>
        <div className="eyebrow">
          {plan.days.length} Tage · {plan.totalNights} Nächte · 20.10.–04.11.2026
        </div>
      </div>
      <h1 className="h1">{variant.name}</h1>
      <p className="muted" style={{ margin: "2px 0 6px" }}>{variant.subtitle}</p>

      <DayBudget />

      <SectionTitle>Was nicht aufgeht</SectionTitle>
      <AdvicePanel />

      <RouteReview />

      <div className="filters" role="tablist" aria-label="Tagesfilter">
        {FILTERS.map((f) => (
          <Chip key={f.id} tone={filter === f.id ? "red" : "ghost"}
            onClick={() => setFilter(f.id)} pressed={filter === f.id}>
            {f.label}
          </Chip>
        ))}
      </div>

      {days.length === 0 ? (
        <Empty>Kein Tag passt zu diesem Filter.</Empty>
      ) : (
        <div className="timeline">
          {days.map((d) => {
            const st = dayStats(all, app.variantId, d.blockId);
            const fit = fitDay(all, app, app.variantId, d);
            const segs = segmentsForDay(app.variantId, d.blockId);
            const main = [...segs].sort((a, b) => (b.durationMin ?? 0) - (a.durationMin ?? 0))[0];
            const isToday = pos.phase === "during" && d.nr === pos.day;
            const isPast = pos.phase === "after" || (pos.phase === "during" && d.nr < pos.day);
            const flex = candidateFor(app.variantId, d.blockId);
            return (
              <div key={d.blockId}>
                <button
                  className={`tl-day${isToday ? " tl-day--today" : ""}${isPast ? " tl-day--past" : ""}`}
                  onClick={() => setOpenDay(d.blockId)}
                  aria-label={`Tag ${d.nr}, ${d.title}, Details öffnen`}
                >
                  <span className="tl-day__dot" aria-hidden />
                  <div className="between">
                    <span className="eyebrow" style={{ color: isToday ? "var(--vermilion)" : "var(--ink-3)" }}>
                      Tag {String(d.nr).padStart(2, "0")} · {formatDate(d.date, "short")}
                    </span>
                    <Stress level={stressOf(fit.verdict, d.stress)} />
                  </div>
                  <div style={{ fontWeight: 750, fontSize: 15.5, marginTop: 2 }}>{d.title}</div>
                  <div className="dim">
                    {d.region} · {d.isDeparture
                      ? `Abflug ${FLIGHTS.inbound.departTime}`
                      : `Nacht: ${d.overnightLabel}`}
                  </div>
                  <div className="food__meta">
                    {main && <Chip tone="indigo">{MODE_LABEL[main.mode]}</Chip>}
                    {st.total > 0 && (
                      <Chip tone={verdictTone(fit.verdict)}>
                        {fit.stops.length} von {st.total} machbar
                      </Chip>
                    )}
                    {st.done > 0 && <Chip tone="ok">{st.done} erledigt</Chip>}
                    {d.foldedFrom.length > 0 && <Chip tone="pink">Verdichtet</Chip>}
                    {d.isExtra && <Chip tone="ok">Eingetauschter Tag</Chip>}
                    {d.isDeparture && <Chip tone="warn">Flug {FLIGHTS.inbound.departTime}</Chip>}
                    {segs.some((s) => s.reservationRequired && s.bookingState !== "booked") && (
                      <Chip tone="warn">Reservierung offen</Chip>
                    )}
                  </div>
                </button>
                {flex && (
                  <div className="flex-row">
                    <button
                      className="btn btn--sm btn--ghost"
                      onClick={() => setDroppedDay(app.variantId, d.blockId)}
                      title="Ersetzt die aktuelle Streichung"
                    >
                      Stattdessen diesen Tag streichen
                    </button>
                  </div>
                )}

                {filter === "all" && ghosts
                  .filter((g) => g.after === d.blockId)
                  .map((g) => (
                    <div key={`ghost-${g.day}`} className="tl-day tl-day--ghost">
                      <span className="tl-day__dot" aria-hidden />
                      <div className="eyebrow" style={{ color: "var(--ink-3)" }}>Gestrichen</div>
                      <div style={{ fontWeight: 750, fontSize: 15.5, marginTop: 2 }}>
                        {g.block.title}
                      </div>
                      <p className="dim" style={{ margin: "4px 0 8px" }}>{g.candidate.consequence}</p>
                      <button
                        className="btn btn--sm"
                        onClick={() => {
                          const trade = tradeOf(app);
                          setDayTrade(app.variantId, {
                            dropped: trade.dropped.filter((x) => x !== g.day),
                            // Ein zurückgeholter Tag muss anderswo wieder abgegeben werden.
                            added: trade.added.slice(0, Math.max(0, trade.dropped.length - 2)),
                          });
                        }}
                      >
                        Zurückholen
                      </button>
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      )}

      <VariantComparison active={app.variantId} />

      {openDay !== null && (
        <DaySheet day={openDay} onClose={() => setOpenDay(null)} />
      )}
    </div>
  );
}

/**
 * Die Tagesbilanz — und der Ort, an dem der Nutzer Tage verschiebt.
 *
 * Der Flug gibt 16 Tage her, die Bausteine beschreiben 17. Mindestens einer muss
 * also raus. Interessanter ist die zweite Bewegung: Wer einen weiteren Tag
 * streicht, bekommt ihn woanders zurück. Nara zwei Nächte zu geben, obwohl die
 * sieben Nara-Ziele zusammen keinen halben Tag füllen, kostet genau den Tag,
 * der in Tokio fehlt.
 *
 * Entschieden wird das hier, nicht im Code. Neben jeder Option steht die
 * durchgerechnete Folge, und zurücknehmen geht jederzeit ohne Datenverlust.
 */
function DayBudget() {
  const app = useAppState();
  const [open, setOpen] = useState(false);
  const plan = useMemo(() => planFor(app), [app]);
  const trade = useMemo(() => tradeOf(app), [app]);
  const balance = useMemo(() => routeBalance(app), [app]);

  const dropped = plan.candidates.filter((c) => trade.dropped.includes(c.day));
  const gained = plan.extras.filter((e) => trade.added.includes(e.day));
  // Ein weiterer Zusatztag ist erst möglich, wenn noch ein Tag frei ist.
  const budget = trade.dropped.length - 1 - trade.added.length;

  function toggleDrop(day: number) {
    const next = trade.dropped.includes(day)
      ? trade.dropped.filter((d) => d !== day)
      : [...trade.dropped, day];
    setDayTrade(app.variantId, {
      dropped: next,
      // Weniger Streichungen tragen weniger Zusatztage.
      added: trade.added.slice(0, Math.max(0, next.length - 1)),
    });
  }

  function toggleAdd(day: number) {
    const next = trade.added.includes(day)
      ? trade.added.filter((d) => d !== day)
      : [...trade.added, day];
    setDayTrade(app.variantId, { dropped: trade.dropped, added: next });
  }

  return (
    <div className="card card--accent">
      <div className="between">
        <div className="stack">
          <span className="eyebrow">Tagesbilanz</span>
          <strong style={{ fontSize: 15 }}>
            {dropped.map((c) => c.label).join(", ") || "Kein Tag gestrichen"}
            {gained.length > 0 && ` → ${gained.map((e) => e.label).join(", ")}`}
          </strong>
        </div>
        <button className="btn btn--sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Fertig" : "Tage tauschen"}
        </button>
      </div>

      <div className="food__meta" style={{ marginTop: 8 }}>
        <Chip tone="ghost">{balance.fits} Ziele im Plan</Chip>
        <Chip tone={balance.stranded > 0 ? "warn" : "ok"}>{balance.stranded} passen nicht</Chip>
        {balance.mustStranded > 0 && <Chip tone="red">{balance.mustStranded} Muss-Ziele übrig</Chip>}
      </div>

      {!open && dropped[0] && (
        <p className="dim" style={{ margin: "8px 0 0" }}>{dropped[0].consequence}</p>
      )}

      {open && (
        <div style={{ marginTop: 12 }}>
          <div className="eyebrow" style={{ color: "var(--ink-3)" }}>Tage abgeben</div>
          {plan.candidates.map((c) => {
            const isActive = trade.dropped.includes(c.day);
            const load = balance.days.find((d) => d.blockId === c.day);
            const impact = trade.dropped.length === 1 && !isActive ? impactOf(app.variantId, c.day) : null;
            return (
              <button
                key={c.day}
                className={`flex-option${isActive ? " flex-option--on" : ""}`}
                onClick={() => toggleDrop(c.day)}
                aria-pressed={isActive}
              >
                <span className={`seal seal--sm${isActive ? " seal--done" : " seal--muted"}`} aria-hidden>
                  {isActive ? "✕" : "○"}
                </span>
                <span className="grow">
                  <span className="goal__name">{c.label}</span>
                  <span className="dim" style={{ display: "block", marginTop: 3 }}>{c.consequence}</span>
                  <span className="food__meta">
                    {load && !isActive && (
                      <Chip tone={load.fill < 0.55 ? "ok" : load.fill > 1 ? "red" : "ghost"}>
                        Füllt {Math.round(load.fill * 100)} % seines Tages
                      </Chip>
                    )}
                    {c.foldInto === null && <Chip tone="warn">Diese Orte entfallen ganz</Chip>}
                    {impact && (
                      <Chip tone={verdictTone(impact.verdict)}>
                        Danach Tag {impact.nr}: {impact.fits} von {impact.total} machbar
                      </Chip>
                    )}
                  </span>
                </span>
              </button>
            );
          })}

          <div className="eyebrow" style={{ color: "var(--ink-3)", marginTop: 14 }}>
            Tage einsetzen {budget > 0 ? `· ${budget} frei` : ""}
          </div>
          {budget <= 0 && gained.length === 0 && (
            <p className="dim" style={{ marginTop: 4 }}>
              Erst einen zweiten Tag abgeben, dann lässt er sich hier einsetzen.
            </p>
          )}
          {plan.extras.map((e) => {
            const isActive = trade.added.includes(e.day);
            const blocked = !isActive && budget <= 0;
            return (
              <button
                key={e.day}
                className={`flex-option${isActive ? " flex-option--on" : ""}`}
                onClick={() => toggleAdd(e.day)}
                aria-pressed={isActive}
                disabled={blocked}
                style={blocked ? { opacity: 0.45 } : undefined}
              >
                <span className={`seal seal--sm${isActive ? " seal--done" : " seal--muted"}`} aria-hidden>
                  {isActive ? "＋" : "○"}
                </span>
                <span className="grow">
                  <span className="goal__name">{e.label}</span>
                  <span className="dim" style={{ display: "block", marginTop: 3 }}>{e.gain}</span>
                  <span className="food__meta">
                    <Chip tone="indigo">Eine Nacht mehr in {e.overnight}</Chip>
                  </span>
                </span>
              </button>
            );
          })}

          <p className="dim" style={{ marginBottom: 0, marginTop: 10 }}>
            Tokio und Kyoto stehen nicht zum Abgeben zur Wahl. Nara schon: die sieben
            Nara-Ziele liegen alle innerhalb von 1,2 km. Wechseln geht jederzeit,
            es geht nichts verloren.
          </p>
        </div>
      )}
    </div>
  );
}

function DaySheet({ day, onClose }: { day: number; onClose: () => void }) {
  const app = useAppState();
  const eff = useMemo(
    () => planFor(app),
    [app],
  );
  const plan: EffectiveDay = eff.days.find((d) => d.blockId === day)!;
  const all = useMemo(() => resolveLocations(app, eff), [app, eff]);
  const goals = locationsForDay(all, day);
  const segs = segmentsForDay(app.variantId, day);
  const food = foodPlanForDay(app.variantId, day);
  const st = dayStats(all, app.variantId, day);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedLoc = selected ? all.find((l) => l.id === selected) ?? null : null;

  if (selectedLoc) {
    return <LocationSheet loc={selectedLoc} variantId={app.variantId} onClose={() => setSelected(null)} />;
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Tag ${day}`}>
        <div className="sheet__grip" />
        <div className="between">
          <div className="eyebrow">Tag {String(plan.nr).padStart(2, "0")} · {formatDate(plan.date)}</div>
          <button className="btn btn--sm btn--ghost" onClick={onClose} aria-label="Schließen">✕</button>
        </div>
        <h2 className="h1" style={{ fontSize: 21 }}>{plan.title}</h2>
        <p className="muted" style={{ marginTop: 0 }}>{plan.subtitle}</p>
        <div className="food__meta">
          <Chip tone="ghost">Nacht: {plan.overnightLabel ?? "Abflug"}</Chip>
          <Chip tone="ghost">{plan.region}</Chip>
          {st.transportMinutes > 0 && <Chip tone="indigo">Transport {formatMinutes(st.transportMinutes)}</Chip>}
          <Chip tone="ghost">{st.total} Orte</Chip>
        </div>

        {plan.notes.map((n, i) => <p key={i} className="dim">› {n}</p>)}

        <SectionTitle>Transport</SectionTitle>
        {segs.length === 0 ? <Empty>Keine Segmente.</Empty> : segs.map((s) => <TransportCard key={s.id} segment={s} />)}

        <SectionTitle>Orte</SectionTitle>
        {goals.length === 0 ? <Empty>Keine Listenorte an diesem Tag.</Empty> : (
          <div className="card">
            {goals.map((g) => (
              <div key={g.id} className="goal">
                <div className="grow">
                  <button className="goal__name" onClick={() => setSelected(g.id)}
                    style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer" }}>
                    {g.name}
                  </button>
                  <div className="dim">{g.region} · {g.durationMin} min</div>
                </div>
                {g.state === "done" && <Chip tone="ok">✓</Chip>}
              </div>
            ))}
          </div>
        )}

        <SectionTitle>Essen</SectionTitle>
        {food ? (
          <>
            {food.anchors.map((s) => <FoodCard key={s.id} spot={s} role="anchor" />)}
            {food.backups.map((s) => <FoodCard key={s.id} spot={s} role="backup" />)}
            <p className="dim">Notlösung: {food.fallback}</p>
          </>
        ) : <Empty>Kein Food-Plan.</Empty>}
      </div>
    </>
  );
}

/** Zeigt ausschließlich die Unterschiede zwischen den beiden Varianten. */
function VariantComparison({ active }: { active: VariantId }) {
  const diffs = useMemo(() => {
    const rows: Array<{ day: number; v2: string; v3: string }> = [];
    for (let day = 1; day <= 17; day++) {
      const a = VARIANTS["variant-2"].days.find((d) => d.day === day)!;
      const b = VARIANTS["variant-3"].days.find((d) => d.day === day)!;
      if (a.title !== b.title || a.overnight !== b.overnight) {
        rows.push({
          day,
          v2: `${a.title} · ${a.overnight ?? "Abflug"}`,
          v3: `${b.title} · ${b.overnight ?? "Abflug"}`,
        });
      }
    }
    return rows;
  }, []);

  const onlyV2 = SEED_LOCATIONS.filter((l) => l.day2 !== null && l.day3 === null);

  return (
    <>
      <SectionTitle>Variantenvergleich</SectionTitle>
      <div className="card">
        <p className="muted" style={{ marginTop: 0 }}>
          Nur die Unterschiede. Aktiv ist {VARIANTS[active].name}.
        </p>
        <div className="food__meta" style={{ marginBottom: 12 }}>
          <Chip tone={active === "variant-3" ? "red" : "pink"}>
            {VARIANTS["variant-3"].name}: Hauptroute
          </Chip>
          <Chip tone={active === "variant-2" ? "red" : "pink"}>
            {VARIANTS["variant-2"].name}: Mietwagen ab Tag 1, Teshima und Nachi
          </Chip>
        </div>
        {diffs.map((r) => (
          <div key={r.day} style={{ borderTop: "1px solid var(--line)", padding: "9px 0" }}>
            <div className="eyebrow" style={{ color: "var(--ink-3)" }}>Baustein {String(r.day).padStart(2, "0")}</div>
            <div className="dim"><strong>{VARIANTS["variant-3"].name}:</strong> {r.v3}</div>
            <div className="dim"><strong>{VARIANTS["variant-2"].name}:</strong> {r.v2}</div>
          </div>
        ))}
        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 9, marginTop: 4 }}>
          <div className="eyebrow" style={{ color: "var(--ink-3)" }}>
            Nur in {VARIANTS["variant-2"].name} eingeplant
          </div>
          {onlyV2.map((l) => <div key={l.id} className="dim">· {l.name}</div>)}
        </div>
      </div>
    </>
  );
}

function verdictTone(v: Verdict): "ok" | "ghost" | "warn" | "red" {
  return v === "entspannt" ? "ok" : v === "machbar" ? "ghost" : v === "sportlich" ? "warn" : "red";
}

/** Die Handschätzung bleibt die Untergrenze, die Rechnung darf sie anheben. */
function stressOf(v: Verdict, base: number): number {
  const fromCalc = v === "entspannt" ? 1 : v === "machbar" ? 2 : v === "sportlich" ? 4 : 5;
  return Math.max(base, fromCalc) as 1 | 2 | 3 | 4 | 5;
}

/**
 * Was kostet diese Streichung wirklich? Gerechnet wird der Tag, der die Orte
 * des gestrichenen Tages übernimmt — dort schlägt die Entscheidung durch.
 */
function impactOf(
  variantId: VariantId,
  droppedDay: number,
): { nr: number; fits: number; total: number; verdict: Verdict } | null {
  const plan = buildPlan(variantId, droppedDay);
  const target = plan.days.find((d) => d.foldedFrom.length > 0);
  if (!target) return null;
  const all = resolveLocations(
    { ...getState(), variantId, dayTrade: { [variantId]: { dropped: [droppedDay], added: [] } } },
    plan,
  );
  const fit = fitDay(all, getState(), variantId, target);
  return {
    nr: target.nr,
    fits: fit.stops.length,
    total: fit.stops.length + fit.overflow.length,
    verdict: fit.verdict,
  };
}

/**
 * Die zweite Meinung zur Tagesaufteilung.
 *
 * Die Rechnung darüber weiß sicher, was zeitlich passt. Sie weiß nicht, ob ein
 * Ort abends leer wird, ob zwei Fahrtage hintereinander zu viel sind oder ob
 * ein Ziel besser früh in der Reise liegt. Genau das wird hier gefragt — auf
 * Knopfdruck, nicht automatisch: das KI-Kontingent ist begrenzt.
 */
function RouteReview() {
  const app = useAppState();
  const [ready, setReady] = useState(false);
  useEffect(() => { void reviewStatus().then(setReady); }, []);
  const review = useRouteReview(app, ready);

  if (!ready) return null;

  return (
    <>
      <SectionTitle
        action={
          <button className="btn btn--sm" disabled={review.busy} onClick={review.load}>
            {review.busy ? "Prüfe …" : review.tips ? "Neu prüfen" : "Route prüfen lassen"}
          </button>
        }
      >
        Zweite Meinung zur Aufteilung
      </SectionTitle>

      {review.error && <p className="dim">{review.error}</p>}

      {review.tips === null ? (
        <p className="dim">
          Die Rechnung oben weiß, was zeitlich passt. Die KI schaut auf das, was sie
          nicht wissen kann: ob ein Ort mehr Nächte hat als Inhalt, ob zwei Fahrtage
          hintereinander zu viel sind, ob ein Tag am falschen Ende der Reise liegt.
        </p>
      ) : review.tips.length === 0 ? (
        <p className="dim">Keine Einwände gegen die Tagesaufteilung.</p>
      ) : (
        review.tips.map((tip, i) => {
          const trade = tradeFromTip(app, tip);
          return (
            <div key={i} className={`advice${tip.kind === "warning" ? " advice--alert" : ""}`}>
              <div className="eyebrow" style={{ color: tip.kind === "warning" ? undefined : "var(--ink-3)" }}>
                {TIP_LABEL[tip.kind]}
              </div>
              <p className="advice__text">{tip.text}</p>
              {tip.days.length > 0 && (
                <div className="food__meta">
                  {tip.days.map((nr) => <Chip key={nr} tone="ghost">Tag {nr}</Chip>)}
                </div>
              )}
              {trade && (
                <button
                  className="btn btn--sm"
                  style={{ marginTop: 10 }}
                  onClick={() => applyTrade(app.variantId, trade)}
                >
                  Vorschlag übernehmen
                </button>
              )}
            </div>
          );
        })
      )}
      <p className="dim" style={{ marginTop: 6 }}>
        Ein Vorschlag, kein Befehl. Übernommen wird nur, was du antippst — und nur
        dann, wenn er zu einem gültigen Tagestausch passt.
      </p>
    </>
  );
}

const TIP_LABEL: Record<string, string> = {
  "day-change": "Tag anders einsetzen",
  balance: "Ziele umverteilen",
  order: "Reihenfolge der Route",
  warning: "Aufgefallen",
};
