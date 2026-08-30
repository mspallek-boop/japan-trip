import { useEffect, useMemo, useRef, useState } from "react";
import { BOOKING_ITEMS, VARIANTS, type VariantId } from "../data/itinerary";
import {
  addCustomLocation, applyEstimates, decideReview,
  getState, logSync, removeCustomLocation, resetAll, setFeedUrl, setReviewEstimate,
  setVariant, toggleBooking, useAppState,
} from "../lib/store";
import { aiStatus, sendChat, type AiStatus, type ChatSuggestion } from "../lib/chat";
import { useCloudStatus } from "../lib/cloud";
import { resolveLocations } from "../lib/trip";
import { planFor } from "../lib/plan";
import { ingestText } from "../lib/feedSync";
import { resolveLink, SOURCE_LIST_URL } from "../lib/sync";
import { refreshListStatus, useListDrift } from "../lib/listWatch";
import { downloadKml, kmlPlaceCount } from "../lib/kml";
import { enrich, enrichStatus, EnrichUnavailableError } from "../lib/enrich";
import { AddPlace } from "../components/AddPlace";
import { SEED_LOCATIONS } from "../data/locations";
import { FOOD_REJECTS, RESEARCH_CHECKPOINT } from "../data/food";
import { Chip, Empty, SectionTitle } from "../components/ui";

export function MoreView() {
  const app = useAppState();

  return (
    <div className="page">
      <div className="eyebrow" style={{ marginTop: 16 }}>Einstellungen und Werkzeuge</div>
      <h1 className="h1">Mehr</h1>

      <AiChat />
      <CloudSyncStatus />

      <VariantSwitcher active={app.variantId} />
      <BookingChecklist />
      <SyncPanel />
      <ReviewQueue />
      <SectionTitle>Eigene Orte</SectionTitle>
      <CustomPlaces />

      <AiPanel />
      <TripSettings />
      <FoodRejects />
      <OfflineStatus />
      <About />
    </div>
  );
}

/**
 * Freies KI-Chatfenster ganz oben unter „Mehr".
 *
 * Man kann in eigenen Worten fragen („suche mehr Torii-Orte entlang der Route
 * und schlag sie als optionale Ziele vor"). Die KI antwortet kurz und liefert
 * konkrete Ortsvorschläge. Übernommen wird nichts von selbst — jeder Vorschlag
 * wird erst auf Tipp zum optionalen Ziel im Plan, mit der Herkunft „KI".
 */
type ChatMsg = { role: "user" | "assistant"; content: string; suggestions?: ChatSuggestion[] };

const EXAMPLE_PROMPTS = [
  "Suche mehr Torii-Orte entlang der Route und schlag sie als optionale Ziele vor.",
  "Welche ruhigen Cafés liegen nah an Tag 5?",
  "Gibt es gute Aussichtspunkte für den Fuji-Tag?",
];

function AiChat() {
  const app = useAppState();
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => { void aiStatus().then(setStatus); }, []);
  const ready = status === null ? null : status.configured;

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const logRef = useRef<HTMLDivElement>(null);

  const plan = useMemo(() => planFor(app), [app]);
  const days = useMemo(
    () => plan.days.map((d) => ({
      nr: d.nr, blockId: d.blockId, title: d.title, region: d.region, overnight: d.overnight,
    })),
    [plan],
  );
  const known = useMemo(
    () => resolveLocations(app, plan).map((l) => l.sourceName),
    [app, plan],
  );

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    const history = msgs.map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "user", content: message }]);
    setBusy(true);
    setError(null);
    try {
      const res = await sendChat({ message, history, days, known });
      setMsgs((m) => [...m, { role: "assistant", content: res.reply, suggestions: res.suggestions }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Abruf fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  function add(s: ChatSuggestion) {
    addCustomLocation({
      name: s.name,
      region: s.region || "Japan",
      category: s.category,
      lat: s.lat,
      lng: s.lng,
      durationMin: s.durationMin,
      priority: "optional",
      day: s.blockId,
      hint: s.reason || "Von der KI vorgeschlagen. Ort in Google Maps prüfen.",
      source: "import",
    });
    setAdded((a) => ({ ...a, [s.name]: true }));
  }

  return (
    <div className="card chat">
      <div className="between">
        <div className="eyebrow" style={{ color: "var(--vermilion)" }}>KI-Assistent</div>
        {status?.configured && (
          <p className="dim" style={{ margin: "2px 0 0", fontSize: 12 }}>
            aktiv über {status.provider}{status.model ? ` · ${status.model}` : ""}
          </p>
        )}
        {ready === false && <Chip tone="warn">Nicht eingerichtet</Chip>}
      </div>

      {msgs.length === 0 && (
        <p className="muted" style={{ margin: "6px 0 10px" }}>
          Frag in eigenen Worten nach Orten — die Vorschläge kannst du als
          optionale Ziele übernehmen. Nichts wird automatisch hinzugefügt.
        </p>
      )}

      {msgs.length > 0 && (
        <div className="chat__log" ref={logRef}>
          {msgs.map((m, i) => (
            <div key={i} className={`chat__msg chat__msg--${m.role}`}>
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.content}</p>
              {m.suggestions && m.suggestions.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  {m.suggestions.map((s) => (
                    <div key={s.name} className="chat__sug">
                      <div className="grow">
                        <strong style={{ fontSize: 14.5 }}>{s.name}</strong>
                        <div className="food__meta" style={{ marginTop: 4 }}>
                          {s.region && <Chip tone="ghost">{s.region}</Chip>}
                          {s.blockId !== null && (
                            <Chip tone="indigo">
                              Tag {plan.days.find((d) => d.blockId === s.blockId)?.nr ?? s.blockId}
                            </Chip>
                          )}
                          <Chip tone="ghost">{s.durationMin} min</Chip>
                          {(s.lat === null || s.lng === null) && (
                            <Chip tone="warn">Koordinate prüfen</Chip>
                          )}
                        </div>
                        {s.reason && <p className="dim" style={{ margin: "6px 0 0" }}>{s.reason}</p>}
                      </div>
                      <button
                        className="btn btn--sm"
                        disabled={added[s.name]}
                        onClick={() => add(s)}
                      >
                        {added[s.name] ? "✓ Optional" : "Als optionales Ziel"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {busy && <div className="chat__msg chat__msg--assistant"><p className="dim" style={{ margin: 0 }}>Denkt nach …</p></div>}
        </div>
      )}

      {error && <p className="dim" style={{ color: "var(--vermilion)" }}>{error}</p>}

      {ready === false ? (
        <div className="dim" style={{ marginBottom: 0 }}>
          {status?.unreachable ? (
            <p style={{ margin: 0 }}>
              Die KI-Route antwortet hier nicht. Lokal ist das normal — die
              Netlify-Functions laufen nur im Deploy oder unter <code>netlify dev</code>.
            </p>
          ) : (
            <>
              <p style={{ margin: 0 }}>
                Es ist noch kein Schlüssel hinterlegt. Zum Aktivieren in Netlify unter
                {" "}<em>Site configuration → Environment variables</em> setzen:
              </p>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                <li><code>AI_API_KEY</code> — der Schlüssel des Anbieters</li>
                <li><code>AI_PROVIDER</code> — <code>gemini</code> (Standard), <code>groq</code>, <code>openrouter</code> oder <code>xai</code></li>
                <li><code>AI_MODEL</code> — optional, sonst das Standardmodell des Anbieters</li>
              </ul>
              <p style={{ margin: "6px 0 0" }}>
                Danach neu ausrollen. Steht der Schlüssel, zeigt diese Stelle Anbieter
                und Modell an — daran siehst du, ob er angekommen ist.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          {msgs.length === 0 && (
            <div className="chat__examples">
              {EXAMPLE_PROMPTS.map((p) => (
                <button key={p} className="chip chip--ghost chip--button" onClick={() => send(p)} disabled={busy || !ready}>
                  {p}
                </button>
              ))}
            </div>
          )}
          <div className="chat__input">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void send(input); } }}
              placeholder={ready === null ? "Prüfe KI …" : "Frag nach Orten, Cafés, Fotopunkten …"}
              disabled={busy || !ready}
              aria-label="Nachricht an den KI-Assistenten"
            />
            <button className="btn btn--primary btn--sm" onClick={() => void send(input)} disabled={busy || !ready || !input.trim()}>
              Senden
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Zeigt an, ob der Zustand mit den anderen Geräten geteilt wird. Kein Schalter —
 * das Teilen läuft von selbst; hier steht nur ehrlich, ob es gerade greift.
 */
function CloudSyncStatus() {
  const { status, lastSyncAt } = useCloudStatus();
  const label =
    status === "synced" ? "Synchron mit allen Geräten"
    : status === "connecting" ? "Verbinde …"
    : status === "local-only" ? "Nur auf diesem Gerät (kein Netz/Server)"
    : "Nur auf diesem Gerät";
  const tone = status === "synced" ? "ok" : status === "connecting" ? "ghost" : "warn";
  return (
    <div className="between" style={{ margin: "10px 2px 0" }}>
      <span className="dim" style={{ fontSize: 12.5 }}>
        Änderungen gelten für alle
        {lastSyncAt && status === "synced" &&
          ` · zuletzt ${new Date(lastSyncAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`}
      </span>
      <Chip tone={tone as "ok" | "ghost" | "warn"}>{label}</Chip>
    </div>
  );
}

function VariantSwitcher({ active }: { active: VariantId }) {
  return (
    <>
      <SectionTitle>Aktive Variante</SectionTitle>
      {(["variant-3", "variant-2"] as VariantId[]).map((id) => {
        const v = VARIANTS[id];
        return (
          <button
            key={id}
            className={`card${active === id ? " card--accent" : ""}`}
            onClick={() => setVariant(id)}
            aria-pressed={active === id}
            style={{ width: "100%", textAlign: "left", cursor: "pointer" }}
          >
            <div className="between">
              <strong>{v.name}</strong>
              {v.isRecommended && <Chip tone="red">Empfohlen</Chip>}
            </div>
            <p className="dim" style={{ margin: "4px 0 0" }}>{v.subtitle}</p>
            {active === id && <Chip tone="ok">Aktiv</Chip>}
          </button>
        );
      })}
      <p className="dim">
        Der Wechsel ändert nur die Tageszuordnung. Fortschritt, Notizen und Favoriten bleiben.
      </p>
    </>
  );
}

function BookingChecklist() {
  const app = useAppState();
  const items = BOOKING_ITEMS.filter((b) => b.variants.includes(app.variantId));
  const done = items.filter((b) => app.bookings[b.id]).length;
  return (
    <>
      <SectionTitle action={<Chip tone={done === items.length ? "ok" : "warn"}>{done}/{items.length}</Chip>}>
        Buchungen
      </SectionTitle>
      <div className="card">
        {items.map((b, i) => (
          <label key={b.id} className="goal" style={{ cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={!!app.bookings[b.id]}
              onChange={() => toggleBooking(b.id)}
              style={{ width: 22, height: 22, minHeight: 0, accentColor: "var(--vermilion)", marginTop: 4 }}
            />
            <div className="grow">
              <div className="goal__name">{i + 1}. {b.label}</div>
              <p className="dim" style={{ margin: "3px 0 0" }}>{b.detail}</p>
            </div>
          </label>
        ))}
      </div>
    </>
  );
}

function SyncPanel() {
  const app = useAppState();
  const [busy, setBusy] = useState<null | "check" | "feed" | "file">(null);
  const [message, setMessage] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState(app.feedUrl ?? "");
  const [setupOpen, setSetupOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const drift = useListDrift();

  /**
   * Gemeinsamer Weg für jede Quelle. Die Arbeit steckt in `feedSync.ts`, damit
   * der Hintergrund-Abgleich exakt dasselbe tut wie dieser Knopf — sonst
   * laufen die beiden Wege mit der Zeit auseinander.
   */
  async function ingest(text: string, sourceLabel: string) {
    const r = await ingestText(text, sourceLabel);
    setMessage(r.message);
  }

  async function runCheck() {
    setBusy("check");
    setMessage(null);
    try {
      await refreshListStatus();
      const s = getState().listStatus;
      const d = s?.count != null ? s.count - (s.acknowledgedCount ?? SEED_LOCATIONS.length) : 0;
      setMessage(
        d === 0
          ? "Kein Unterschied zum übernommenen Stand. Nichts zu tun."
          : d > 0
            ? `Die Liste hat ${d} Orte mehr als der Stand hier.`
            : `Die Liste hat ${-d} Orte weniger. Entfernte Orte werden markiert, nie gelöscht.`,
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Abruf fehlgeschlagen.");
    } finally {
      setBusy(null);
    }
  }

  /** Nimmt jeden Google-Maps-Link und behandelt ihn passend zu seinem Typ. */
  async function runLink(url = linkInput) {
    if (!url.trim()) return;
    setBusy("feed");
    setMessage(null);
    try {
      const result = await resolveLink(url);

      if (result.kind === "saved-list") {
        setMessage(
          `Das ist eure gespeicherte Liste „${result.meta.name ?? "?"}" mit ` +
          `${result.meta.count ?? "?"} Orten. Den Zustand kennt die App bereits — ` +
          "die einzelnen Orte gibt Google daraus aber nicht heraus. " +
          "Richte dafür einmalig eine My-Maps-Karte ein, siehe unten.",
        );
        setSetupOpen(true);
        return;
      }

      if (result.kind === "place") {
        setMessage(
          "Das ist der Link zu einem einzelnen Ort. Nimm dafür unten " +
          "„Ort hinzufügen“ — dort werden Koordinaten, Dauer und Tag gesetzt.",
        );
        return;
      }

      // Eine funktionierende Quelle wird dauerhaft gemerkt.
      setFeedUrl(url.trim());
      await ingest(result.body, result.kind === "my-maps" ? "my-maps" : "feed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Abruf fehlgeschlagen.";
      logSync({
        at: new Date().toISOString(), source: "link", status: "error",
        message: msg, added: 0, changed: 0, removedUpstream: 0,
      });
      setMessage(msg);
    } finally {
      setBusy(null);
    }
  }

  const status = app.listStatus;

  return (
    <>
      <SectionTitle
        action={drift.delta !== 0 ? <Chip tone="red">{drift.delta > 0 ? `+${drift.delta}` : drift.delta}</Chip> : undefined}
      >
        Google-Liste
      </SectionTitle>

      <div className="card">
        <div className="food__meta">
          <Chip tone="ghost">Übernommen: {status?.acknowledgedCount ?? SEED_LOCATIONS.length}</Chip>
          {status?.count != null && (
            <Chip tone={drift.delta === 0 ? "ok" : "warn"}>In der Liste: {status.count}</Chip>
          )}
        </div>

        <p className="muted" style={{ marginTop: 10 }}>
          Die App fragt den Zustand eurer Liste von selbst ab, höchstens stündlich.
          Du musst dafür keinen Link einfügen.
        </p>

        {status && (
          <p className="dim" style={{ margin: "8px 0 0" }}>
            {status.updatedAt &&
              `Liste zuletzt geändert: ${new Date(status.updatedAt).toLocaleString("de-DE")}. `}
            Zuletzt geprüft: {new Date(status.checkedAt).toLocaleString("de-DE")}.
          </p>
        )}

        <div className="goal__actions">
          <button className="btn btn--sm" disabled={busy !== null} onClick={runCheck}>
            {busy === "check" ? "Prüfe …" : "Jetzt prüfen"}
          </button>
          <a className="btn btn--sm btn--ghost" href={SOURCE_LIST_URL} target="_blank" rel="noreferrer">
            Liste öffnen
          </a>
        </div>

        {message && <p className="muted" style={{ marginTop: 10 }}>{message}</p>}
      </div>

      {/* ---- Dauerhafte Quelle für die Inhalte ---- */}
      <div className="card">
        <div className="eyebrow">Inhalte automatisch holen</div>

        {app.feedUrl ? (
          <>
            <p className="muted" style={{ margin: "6px 0 0" }}>
              Eingerichtet. Die App holt den Inhalt dieser Karte von selbst —
              beim Start und danach höchstens stündlich. Neue Orte landen in der
              Prüfliste weiter unten, nie direkt im Reiseplan.
            </p>
            <p className="dim" style={{ margin: "6px 0 0", wordBreak: "break-all" }}>
              {app.feedUrl}
            </p>
            <div className="goal__actions">
              <button
                className="btn btn--primary btn--sm"
                disabled={busy !== null}
                onClick={() => runLink(app.feedUrl!)}
              >
                {busy === "feed" ? "Lade …" : "Jetzt sofort abgleichen"}
              </button>
              <button className="btn btn--sm btn--ghost" onClick={() => { setFeedUrl(null); setLinkInput(""); }}>
                Quelle entfernen
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted" style={{ margin: "6px 0 0" }}>
              Aus einer gespeicherten Liste gibt Google nur Anzahl und Änderungsdatum
              heraus, nicht die Orte selbst. Für automatische Inhalte braucht es eine
              My-Maps-Karte — einmal einrichten, dann läuft es dauerhaft.
            </p>

            <button
              className="btn btn--sm btn--block"
              style={{ marginTop: 12 }}
              onClick={() => setSetupOpen((v) => !v)}
              aria-expanded={setupOpen}
            >
              {setupOpen ? "Anleitung zu" : "In drei Schritten einrichten"}
            </button>

            {setupOpen && (
              <ol className="setup">
                <li>
                  <strong>Orte exportieren.</strong> Lädt {kmlPlaceCount()} Orte als
                  KML-Datei, damit du nicht bei null anfängst.
                  <button className="btn btn--sm" style={{ marginTop: 8 }} onClick={downloadKml}>
                    KML herunterladen
                  </button>
                </li>
                <li>
                  <strong>In My Maps importieren.</strong> Auf{" "}
                  <a href="https://www.google.com/maps/d/" target="_blank" rel="noreferrer">
                    google.com/maps/d
                  </a>{" "}
                  eine neue Karte anlegen, die KML-Datei importieren und die Karte auf
                  öffentlich stellen. Ab jetzt dort weiterpflegen.
                </li>
                <li>
                  <strong>Link einmal hier eintragen.</strong> In My Maps auf Teilen,
                  Link kopieren, unten einfügen. Danach genügt ein Tippen.
                </li>
              </ol>
            )}

            <label className="field" style={{ marginTop: 14 }}>
              <span>Google-Maps-Link oder Feed-URL</span>
              <input
                type="text"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="My-Maps-Link, Listen-Link oder KML-URL"
              />
            </label>
            <button
              className="btn btn--sm btn--block"
              disabled={busy !== null || linkInput.trim() === ""}
              onClick={() => runLink()}
            >
              {busy === "feed" ? "Lade …" : "Link auswerten"}
            </button>
          </>
        )}

        <div className="rule" />

        <button
          className="btn btn--sm btn--block btn--ghost"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
        >
          Stattdessen Datei importieren
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".kml,.csv,.json,.geojson,text/csv,application/json"
          style={{ display: "none" }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy("file");
            setMessage(null);
            try {
              await ingest(await f.text(), `datei:${f.name}`);
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Import fehlgeschlagen.");
            } finally {
              setBusy(null);
              e.target.value = "";
            }
          }}
        />
      </div>

      {app.syncLog.length > 0 && (
        <div className="card card--flat">
          <div className="eyebrow" style={{ color: "var(--ink-3)" }}>Protokoll</div>
          {app.syncLog.map((e, i) => (
            <div key={i} style={{ borderTop: i === 0 ? 0 : "1px solid var(--line)", padding: "7px 0" }}>
              <div className="row">
                <Chip tone={e.status === "ok" ? "ok" : e.status === "empty" ? "ghost" : "warn"}>
                  {e.status}
                </Chip>
                <span className="dim">{new Date(e.at).toLocaleString("de-DE")}</span>
              </div>
              <p className="dim" style={{ margin: "4px 0 0" }}>{e.source} · {e.message}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function ReviewQueue() {
  const app = useAppState();
  const pending = app.reviewQueue.filter((r) => r.decision === "pending");
  const [ai, setAi] = useState<{ configured: boolean; provider: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void enrichStatus().then(setAi);
  }, []);

  /**
   * Schätzt Aufenthaltsdauer und Wichtigkeit für alle offenen Einträge.
   * Ohne diese Werte kann die Tagesrechnung neue Orte nicht einplanen.
   */
  async function estimateAll() {
    if (pending.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const results = await enrich(
        pending.map((r) => ({ name: r.name, region: r.region })),
      );
      for (const r of results) {
        const match = pending.find((p) => p.name === r.name);
        if (match) {
          setReviewEstimate(match.id, {
            durationMin: r.durationMin,
            category: r.category,
            priority: r.priority,
            reason: r.reason,
          });
        }
      }
      logSync({
        at: new Date().toISOString(), source: "ki-schaetzung", status: "ok",
        message: `${results.length} Orte geschätzt.`, added: 0, changed: results.length, removedUpstream: 0,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Schätzung fehlgeschlagen.";
      setError(msg);
      if (err instanceof EnrichUnavailableError && !err.configured) {
        setAi({ configured: false, provider: null });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionTitle action={pending.length > 0 ? <Chip tone="red">{pending.length}</Chip> : undefined}>
        Zu prüfen
      </SectionTitle>
      {ai && pending.length > 0 && (
        <div className="card card--flat">
          {ai.configured ? (
            <>
              <p className="muted" style={{ marginTop: 0 }}>
                Neue Orte haben noch keine Aufenthaltsdauer. Ohne die kann die
                Tagesrechnung sie nicht einplanen.
              </p>
              <button className="btn btn--primary btn--sm" disabled={busy} onClick={estimateAll}>
                {busy ? "Schätze …" : `Dauer für ${pending.length} Orte schätzen`}
              </button>
              <p className="dim" style={{ margin: "8px 0 0" }}>
                Anbieter: {ai.provider}. Vorschläge werden nicht automatisch übernommen.
              </p>
            </>
          ) : (
            <>
              <div className="eyebrow" style={{ color: "var(--ink-3)" }}>KI nicht eingerichtet</div>
              <p className="muted" style={{ margin: "5px 0 0" }}>
                Ohne hinterlegten Schlüssel schätzt die App nichts. Neue Orte bekommen
                60 Minuten als Platzhalter — den du im Ort selbst anpassen kannst.
              </p>
              <p className="dim" style={{ margin: "8px 0 0" }}>
                Einrichten: in Netlify unter Environment variables <code>AI_API_KEY</code>{" "}
                setzen, optional <code>AI_PROVIDER</code> (gemini, groq, openrouter, xai).
              </p>
            </>
          )}
          {error && <p className="dim" style={{ marginTop: 8 }}>{error}</p>}
        </div>
      )}

      {app.reviewQueue.length === 0 ? (
        <Empty>Keine neuen Orte. Importierte Orte landen hier, nie direkt im Plan.</Empty>
      ) : (
        <div className="card">
          {app.reviewQueue.map((r) => (
            <div key={r.id} className="goal">
              <div className="grow">
                <div className="goal__name">{r.name}</div>
                <div className="food__meta">
                  <Chip tone={r.confidence === "hoch" ? "ok" : r.confidence === "mittel" ? "ghost" : "warn"}>
                    {r.suggestedDay ? `Tag ${r.suggestedDay}` : "Kein Tag"} · {r.confidence} · {r.score}
                  </Chip>
                  {r.decision !== "pending" && <Chip tone="indigo">{r.decision}</Chip>}
                </div>
                <p className="dim" style={{ margin: "5px 0 0" }}>{r.reasons.join(" · ")}</p>
                {r.estimate && (
                  <div className="food__meta">
                    <Chip tone="indigo">{r.estimate.durationMin} min vor Ort</Chip>
                    <Chip tone="ghost">{r.estimate.priority}</Chip>
                    {r.estimate.reason && <Chip tone="ghost">{r.estimate.reason}</Chip>}
                  </div>
                )}
                {r.decision === "pending" && (
                  <div className="goal__actions">
                    <button className="btn btn--sm btn--primary"
                      onClick={() => decideReview(r.id, "accepted")}>Übernehmen</button>
                    <button className="btn btn--sm"
                      onClick={() => decideReview(r.id, "optional")}>Als optional</button>
                    <button className="btn btn--sm btn--ghost"
                      onClick={() => decideReview(r.id, "ignored")}>Ignorieren</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/**
 * Lässt die KI die Aufenthaltsdauern schätzen — die Zahl, an der die gesamte
 * Tagesrechnung hängt. Die Seed-Werte sind grobe Annahmen; von Hand gesetzte
 * Dauern werden nie überschrieben.
 */
/** Eigene Ergänzungen: hinzufügen, sehen, entfernen. */
function CustomPlaces() {
  const app = useAppState();
  const plan = useMemo(
    () => planFor(app),
    [app],
  );
  const nrOf = (block: number | null) =>
    block === null ? null : plan.days.find((d) => d.blockId === block)?.nr ?? null;

  return (
    <>
      {app.customLocations.length > 0 && (
        <div className="card">
          {app.customLocations.map((c) => (
            <div key={c.id} className="goal">
              <div className="grow">
                <div className="goal__name">{c.name}</div>
                <div className="dim">
                  {c.region} · {c.durationMin} min
                  {nrOf(c.day) ? ` · Tag ${nrOf(c.day)}` : " · keinem Tag zugeordnet"}
                </div>
                <div className="food__meta">
                  <Chip tone="ghost">
                    {c.source === "manual" ? "Von dir" : c.source === "review" ? "Aus der Prüfliste" : "Importiert"}
                  </Chip>
                  {c.lat === null && <Chip tone="warn">Ohne Koordinate</Chip>}
                </div>
              </div>
              <button
                className="btn btn--sm btn--ghost"
                onClick={() => removeCustomLocation(c.id)}
                aria-label={`${c.name} entfernen`}
              >
                Entfernen
              </button>
            </div>
          ))}
        </div>
      )}
      <AddPlace />
      <p className="dim" style={{ margin: "8px 0 0" }}>
        Aus einer gespeicherten Google-Liste lassen sich Einträge nicht auslesen.
        Wenn dort etwas dazukommt, trägst du es hier in ein paar Sekunden nach.
      </p>
    </>
  );
}

function AiPanel() {
  const app = useAppState();
  const [ai, setAi] = useState<{ configured: boolean; provider: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);

  useEffect(() => {
    void enrichStatus().then(setAi);
  }, []);

  const plan = useMemo(
    () => planFor(app),
    [app],
  );
  const all = useMemo(() => resolveLocations(app, plan), [app, plan]);

  const pendingSeed = all.filter(
    (l) => l.durationSource === "seed" && l.durationMin > 0,
  );
  const estimated = all.filter((l) => l.durationSource === "ai").length;
  const manual = all.filter((l) => l.durationSource === "manual").length;

  async function estimateAllDurations() {
    setBusy(true);
    setProgressText(null);
    const batchSize = 20;
    let applied = 0;
    try {
      for (let i = 0; i < pendingSeed.length; i += batchSize) {
        const batch = pendingSeed.slice(i, i + batchSize);
        setProgressText(
          `Schätze ${i + 1}–${Math.min(i + batchSize, pendingSeed.length)} von ${pendingSeed.length} …`,
        );
        const results = await enrich(
          batch.map((l) => ({ name: l.name, region: l.region })),
        );
        applied += applyEstimates(
          results.flatMap((r) => {
            const match = batch.find((l) => l.name === r.name);
            return match
              ? [{ locationId: match.id, durationMin: r.durationMin, priority: r.priority }]
              : [];
          }),
        );
      }
      logSync({
        at: new Date().toISOString(), source: "ki-dauern", status: "ok",
        message: `${applied} Aufenthaltsdauern geschätzt.`,
        added: 0, changed: applied, removedUpstream: 0,
      });
      setProgressText(`${applied} Dauern übernommen. Alle Tage sind neu gerechnet.`);
    } catch (err) {
      setProgressText(err instanceof Error ? err.message : "Schätzung fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionTitle
        action={ai?.configured ? <Chip tone="ok">{ai.provider}</Chip> : undefined}
      >
        Aufenthaltsdauern
      </SectionTitle>

      <div className="card">
        <div className="food__meta">
          <Chip tone="ghost">{pendingSeed.length} geschätzt von mir</Chip>
          {estimated > 0 && <Chip tone="indigo">{estimated} von der KI</Chip>}
          {manual > 0 && <Chip tone="ok">{manual} von dir</Chip>}
        </div>

        <p className="muted" style={{ marginTop: 10 }}>
          An der Aufenthaltsdauer hängt die gesamte Tagesrechnung. Die Startwerte
          sind grobe Annahmen — die KI schätzt sie pro Ort neu.
        </p>

        {ai?.configured ? (
          <>
            <button
              className="btn btn--primary btn--sm btn--block"
              style={{ marginTop: 12 }}
              disabled={busy || pendingSeed.length === 0}
              onClick={estimateAllDurations}
            >
              {busy
                ? "Läuft …"
                : pendingSeed.length === 0
                  ? "Alles geschätzt"
                  : `${pendingSeed.length} Dauern schätzen lassen`}
            </button>
            <p className="dim" style={{ margin: "8px 0 0" }}>
              Was du selbst eingestellt hast, bleibt unangetastet.
            </p>
          </>
        ) : (
          <p className="dim" style={{ marginTop: 10 }}>
            Keine KI hinterlegt. In Netlify <code>AI_API_KEY</code> setzen,
            optional <code>AI_PROVIDER</code> (gemini, groq, openrouter, xai).
          </p>
        )}

        {progressText && (
          <p className="muted" style={{ marginTop: 10 }}>{progressText}</p>
        )}
      </div>
    </>
  );
}

function TripSettings() {
  return (
    <>
      <SectionTitle>Reise-Einstellungen</SectionTitle>
      <div className="card">
        <div className="eyebrow" style={{ color: "var(--warn)" }}>Noch offen</div>
        <p className="muted" style={{ marginTop: 5 }}>
          Ernährungsvorlieben, Allergien und Zielbudget sind nicht hinterlegt.
          Der Food-Plan wird deshalb bewusst NICHT still gefiltert — alles bleibt sichtbar.
        </p>
        <p className="dim">
          Food-Auswahl ist forum-kuratiert, Stand {RESEARCH_CHECKPOINT}.
          Öffnungstage, Last Order und Reservierungsregeln im Oktober 2026 erneut prüfen.
        </p>
      </div>
    </>
  );
}

/** Bewusst verworfene Food-Kandidaten bleiben sichtbar, statt still zurückzukehren. */
function FoodRejects() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SectionTitle
        action={
          <button className="btn btn--sm btn--ghost" onClick={() => setOpen((v) => !v)}>
            {open ? "Zu" : "Zeigen"}
          </button>
        }
      >
        Bewusst nicht empfohlen
      </SectionTitle>
      {open && (
        <div className="card">
          {FOOD_REJECTS.map((r, i) => (
            <div key={r.what} style={{ borderTop: i === 0 ? 0 : "1px solid var(--line)", padding: "9px 0" }}>
              <strong style={{ fontSize: 14 }}>{r.what}</strong>
              <p className="dim" style={{ margin: "3px 0 0" }}>{r.why}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function OfflineStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return (
    <>
      <SectionTitle>Offline</SectionTitle>
      <div className="card">
        <div className="food__meta">
          <Chip tone={online ? "ok" : "warn"}>{online ? "Online" : "Offline"}</Chip>
          <Chip tone="ghost">App-Shell im Cache</Chip>
          <Chip tone="ghost">Karte ohne Tiles</Chip>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          Plan, Orte, Karte und Fortschritt funktionieren ohne Netz. Google-Maps-Links
          brauchen naturgemäß eine Verbindung.
        </p>
        <button className="btn btn--sm btn--ghost" style={{ marginTop: 8 }}
          onClick={() => {
            if (confirm("Wirklich alle lokalen Daten löschen? Fortschritt, Notizen und Favoriten gehen verloren.")) {
              resetAll();
            }
          }}>
          Lokale Daten zurücksetzen
        </button>
      </div>
    </>
  );
}

function About() {
  return (
    <>
      <SectionTitle>Über</SectionTitle>
      <div className="card card--flat">
        <p className="dim" style={{ marginTop: 0 }}>
          Japan Roadmap Companion · 20.10.–05.11.2026 · Zeitlogik in Asia/Tokyo.
          Alle Daten liegen lokal im Browser. Keine Konten, kein Tracking, keine API-Schlüssel.
        </p>
      </div>
    </>
  );
}
