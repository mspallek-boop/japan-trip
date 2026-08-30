import { useEffect, useRef, useState } from "react";
import { setCustomName, setDuration, setPriority, setProgress, toggleFavorite } from "../lib/store";
import {
  CATEGORY_GLYPH, CATEGORY_LABEL, googleDirectionsUrl, googleMapsUrl,
  type ResolvedLocation,
} from "../lib/trip";
import { formatKm } from "../lib/geo";
import { Chip } from "./ui";
import { VARIANTS, type VariantId } from "../data/itinerary";
import { planFor } from "../lib/plan";
import { useAppState } from "../lib/store";
import { LIST_FOOD_META } from "../data/food";

const PRECISION_LABEL: Record<string, string> = {
  exact: "Koordinate aus dem Namen geparst",
  known: "Bekannte Position",
  area: "Gebiets-Mittelpunkt, bewusst grob",
};

const DURATION_SOURCE: Record<string, string> = {
  seed: " (geschätzt)",
  ai: " (KI-Schätzung)",
  manual: " (von dir)",
};

/** In 5-Minuten-Raster fassen, nie negativ. */
function snap5(n: number): number {
  return Math.max(0, Math.round(n / 5) * 5);
}

/**
 * Aufenthaltsdauer: breiter Slider in 5-Minuten-Schritten, plus die Minutenzahl
 * zum Antippen und Eintippen. Der Slider deckt die volle Breite ab, damit man
 * die Minuten unterwegs mit dem Daumen leicht trifft.
 */
function DurationField({ loc }: { loc: ResolvedLocation }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(String(loc.durationMin));

  useEffect(() => {
    if (!editing) setText(String(loc.durationMin));
  }, [loc.durationMin, editing]);

  function commit() {
    const n = Number(text);
    if (Number.isFinite(n)) setDuration(loc.id, snap5(n));
    setEditing(false);
  }

  // Slider bis mindestens 5 h; getippte Ausreißer bleiben trotzdem sichtbar.
  const max = Math.max(300, snap5(loc.durationMin));

  return (
    <div className="field">
      <div className="field__row">
        <span>Aufenthalt{DURATION_SOURCE[loc.durationSource]}</span>
        {editing ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <input
              type="number"
              inputMode="numeric"
              step={5}
              min={0}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={(e) => e.target.select()}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); commit(); }
                if (e.key === "Escape") { setText(String(loc.durationMin)); setEditing(false); }
              }}
              style={{ width: 84, textAlign: "right", marginBottom: 0 }}
              aria-label="Aufenthaltsdauer in Minuten eintippen"
            />
            <span className="dim">min</span>
          </span>
        ) : (
          <button
            type="button"
            className="numtap"
            onClick={() => setEditing(true)}
            aria-label="Aufenthaltsdauer eintippen"
          >
            {loc.durationMin} min
          </button>
        )}
      </div>
      <input
        type="range"
        className="range"
        min={0}
        max={max}
        step={5}
        value={Math.min(max, loc.durationMin)}
        onChange={(e) => setDuration(loc.id, Number(e.target.value))}
        aria-label="Aufenthaltsdauer einstellen"
      />
      <div className="field__row">
        <span className="dim">Geht direkt in die Tagesrechnung ein.</span>
        {loc.durationSource !== "seed" && (
          <button className="btn btn--sm btn--ghost" onClick={() => setDuration(loc.id, null)}>
            Zurücksetzen
          </button>
        )}
      </div>
    </div>
  );
}

export function LocationSheet({
  loc, variantId, distanceKm, onClose,
}: {
  loc: ResolvedLocation;
  variantId: VariantId;
  distanceKm?: number | null;
  onClose: () => void;
}) {
  const [note, setNote] = useState(loc.note ?? "");
  const [name, setName] = useState(loc.name);
  useEffect(() => { setName(loc.name); }, [loc.name]);
  const app = useAppState();
  const plan = planFor(app, variantId);
  const dayNr = (block: number) => plan.days.find((d) => d.blockId === block)?.nr ?? block;

  /**
   * Name und Notiz sind die einzigen freien Textfelder und werden bewusst NICHT
   * beim Verlassen des Feldes gespeichert. Sonst hätte „✓ Speichern" keine
   * eigene Bedeutung: Der Fokuswechsel hätte den Text längst geschrieben, und
   * ✕ würde die Änderung trotzdem behalten. Alle anderen Bedienelemente des
   * Sheets (Schieber, Auswahl, Knöpfe) wirken weiterhin sofort — die sind
   * einzelne Entscheidungen, kein Entwurf.
   */
  const dirty = name.trim() !== loc.name || note.trim() !== (loc.note ?? "");

  /**
   * Entspricht der Name wieder dem Original, wird die Überschreibung gelöscht
   * statt sie mit demselben Text neu zu setzen. Sonst trägt der Ort dauerhaft
   * einen „eigenen" Namen, der keiner ist — und die Rücksetzen-Schaltfläche
   * bliebe für immer sichtbar.
   */
  function commitText(id: string, n: string, t: string) {
    setCustomName(id, n.trim() === loc.sourceName ? null : n);
    setProgress(id, { note: t.trim() || undefined });
  }

  function save() {
    commitText(loc.id, name, note);
    discarded.current = true; // schon geschrieben, das Netz darf nicht nochmal greifen
    onClose();
  }

  /**
   * Schließen ohne zu speichern. Weil Name und Notiz jetzt erst auf „✓ Speichern"
   * geschrieben werden, würde ein Klick neben das Sheet oder Escape getippten
   * Text lautlos verlieren — deshalb wird in dem Fall nachgefragt.
   */
  /** Wurde bewusst verworfen? Dann darf beim Abbau nichts nachgespeichert werden. */
  const discarded = useRef(false);

  function closeGuarded() {
    if (dirty && !confirm("Name oder Notiz wurden geändert und sind nicht gespeichert. Änderungen verwerfen?")) return;
    discarded.current = true;
    onClose();
  }

  /**
   * Rettungsnetz für das Verschwinden ohne Haken und ohne ✕: Das Sheet kann
   * abgebaut werden, ohne dass ein Schließen-Knopf gedrückt wurde — etwa wenn
   * die Hauptnavigation per Tastatur erreicht und der Tab gewechselt wird, oder
   * wenn die Elternansicht neu aufbaut. Ohne dieses Netz wären Name und Notiz
   * kommentarlos weg. Bewusstes Verwerfen über ✕/Escape bleibt davon unberührt.
   *
   * Die Werte kommen aus Refs, damit die Aufräumfunktion beim Abbau den
   * aktuellen Stand sieht und nicht den vom ersten Rendern.
   */
  const latest = useRef({ dirty, name, note, id: loc.id });
  latest.current = { dirty, name, note, id: loc.id };

  useEffect(() => () => {
    const l = latest.current;
    if (!l.dirty || discarded.current) return;
    commitText(l.id, l.name, l.note);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") closeGuarded(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const day = loc.day;
  const dayPlan = day ? plan.days.find((d) => d.blockId === day) : null;
  const isFood = loc.category === "food" || LIST_FOOD_META[loc.id] !== undefined;

  return (
    <>
      <div className="sheet-backdrop" onClick={closeGuarded} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={loc.name}>
        <div className="sheet__grip" />

        <div className="row" style={{ alignItems: "flex-start" }}>
          <span className={`seal${loc.state === "done" ? " seal--done" : ""}`} aria-hidden>
            {CATEGORY_GLYPH[loc.category]}
          </span>
          <div className="grow">
            <div className="eyebrow">{loc.region} · {CATEGORY_LABEL[loc.category]}</div>
            <h2 className="h1" style={{ fontSize: 20, margin: "3px 0 0" }}>{loc.name}</h2>
          </div>
          <div className="row" style={{ gap: 6, margin: 0 }}>
            <button
              className={`btn btn--sm${dirty ? " btn--primary" : ""}`}
              onClick={save}
              aria-label="Name und Notiz speichern und schließen"
            >✓ Speichern</button>
            <button
              className="btn btn--sm btn--ghost"
              onClick={closeGuarded}
              aria-label={dirty ? "Änderungen verwerfen und schließen" : "Schließen"}
            >✕</button>
          </div>
        </div>

        <div className="food__meta" style={{ marginTop: 10 }}>
          {loc.droppedWithDay
            ? <Chip tone="warn">Entfällt, weil der Tag gestrichen wurde</Chip>
            : loc.excluded
              ? <Chip tone="warn">In {VARIANTS[variantId].name} nicht eingeplant</Chip>
              : day && dayPlan
                ? <Chip tone="red">Tag {dayPlan.nr} · {dayPlan.title}</Chip>
                : <Chip tone="ghost">Keinem Tag zugeordnet</Chip>}
          {loc.locked && <Chip tone="indigo">Manuell gesetzt</Chip>}
          <Chip tone={loc.priority === "must" ? "red" : "ghost"}>
            {loc.priority === "must" ? "Muss" : loc.priority === "high" ? "Hoch" : loc.priority === "optional" ? "Optional" : "Normal"}
          </Chip>
          {loc.durationMin > 0 && <Chip tone="ghost">ca. {loc.durationMin} min</Chip>}
          {typeof distanceKm === "number" && <Chip tone="ghost">{formatKm(distanceKm)} entfernt</Chip>}
          {isFood && <Chip tone="pink">Food-Spot aus der Liste</Chip>}
          {loc.precision
            ? <Chip tone="ghost">{PRECISION_LABEL[loc.precision]}</Chip>
            : <Chip tone="warn">Koordinate ungeklärt</Chip>}
        </div>

        {loc.hint && <p className="muted" style={{ marginTop: 10 }}>{loc.hint}</p>}
        {loc.note && <p className="muted" style={{ marginTop: 6 }}>✎ {loc.note}</p>}

        <p className="dim" style={{ marginTop: 10 }}>
          Öffnungszeiten liegen offline nicht vor. Vor dem Losgehen in Google Maps prüfen.
        </p>

        <div className="goal__actions" style={{ marginTop: 12 }}>
          <button className="btn btn--primary btn--sm"
            onClick={() => setProgress(loc.id, { state: loc.state === "done" ? "planned" : "done" })}>
            {loc.state === "done" ? "Doch nicht erledigt" : "Erledigt"}
          </button>
          <button className="btn btn--sm"
            onClick={() => setProgress(loc.id, { state: loc.state === "next" ? "planned" : "next" })}>
            Als Nächstes
          </button>
          <button className="btn btn--sm"
            onClick={() => setProgress(loc.id, { state: loc.state === "skipped" ? "planned" : "skipped" })}>
            {loc.state === "skipped" ? "Zurückholen" : "Überspringen"}
          </button>
          <button className="btn btn--sm" onClick={() => toggleFavorite(loc.id)}>
            {loc.favorite ? "★ Favorit" : "☆ Favorit"}
          </button>
        </div>

        <div className="goal__actions">
          <a className="btn btn--sm" href={googleMapsUrl(loc)} target="_blank" rel="noreferrer">In Google Maps</a>
          <a className="btn btn--sm" href={googleDirectionsUrl(loc)} target="_blank" rel="noreferrer">Route starten</a>
        </div>

        <hr className="rule" />

        <label className="field">
          <span>Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
            placeholder={loc.sourceName}
            aria-label="Eigener Name für diesen Ort"
          />
          <div className="field__row">
            <span className="dim">
              {loc.name !== loc.sourceName
                ? `Original: ${loc.sourceName}`
                : "Eigener Anzeigename, überall in der App. Die Kartensuche bleibt am Original."}
            </span>
            {loc.name !== loc.sourceName && (
              <button
                className="btn btn--sm btn--ghost"
                onClick={() => { setCustomName(loc.id, null); setName(loc.sourceName); }}
              >
                Zurücksetzen
              </button>
            )}
          </div>
        </label>

        <label className="field">
          <span>Auf einen anderen Tag legen</span>
          <select
            value={loc.locked ? String(loc.day) : ""}
            onChange={(e) =>
              setProgress(loc.id, {
                lockedDay: e.target.value === "" ? null : Number(e.target.value),
              })
            }
          >
            <option value="">
              Automatisch ({loc.excluded ? "nicht eingeplant" : `Tag ${dayNr(day!)}`})
            </option>
            {plan.days.map((d) => (
              <option key={d.blockId} value={d.blockId}>Tag {d.nr} · {d.title}</option>
            ))}
          </select>
        </label>

        <DurationField loc={loc} />

        <label className="field">
          <span>Wichtigkeit</span>
          <select
            value={loc.priority}
            onChange={(e) =>
              setPriority(loc.id, e.target.value as "must" | "high" | "normal" | "optional")
            }
          >
            <option value="must">Muss — wird zuerst eingeplant</option>
            <option value="high">Hoch</option>
            <option value="normal">Normal</option>
            <option value="optional">Optional — fällt zuerst raus</option>
          </select>
        </label>

        {dirty && (
          <p className="dim" style={{ margin: "0 0 10px" }}>
            Name und Notiz sind noch nicht gespeichert — „✓ Speichern" übernimmt sie,
            ✕ verwirft sie. Alles andere im Sheet wirkt sofort.
          </p>
        )}

        <label className="field">
          <span>Notiz</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Eigene Notiz, bleibt bei Variantenwechsel und Sync erhalten."
          />
        </label>
      </div>
    </>
  );
}
