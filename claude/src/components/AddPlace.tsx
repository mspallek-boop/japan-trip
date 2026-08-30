import { useMemo, useState } from "react";
import { addCustomLocation, useAppState } from "../lib/store";
import { geocodePlace, resolveLink } from "../lib/sync";
import { enrich, enrichStatus } from "../lib/enrich";
import { planFor } from "../lib/plan";
import { resolveLocations } from "../lib/trip";
import { suggestDay } from "../lib/suggest";
import { SEED_LOCATIONS, type SeedCategory } from "../data/locations";
import { haversineKm } from "../lib/geo";
import { Chip } from "./ui";

/** Region des nächstgelegenen bekannten Ortes, wenn er nah genug liegt. */
function nearestRegion(lat: number, lng: number, maxKm = 60): string | null {
  let best: { region: string; km: number } | null = null;
  for (const l of SEED_LOCATIONS) {
    if (l.lat === null || l.lng === null) continue;
    const km = haversineKm(lat, lng, l.lat, l.lng);
    if (!best || km < best.km) best = { region: l.region, km };
  }
  return best && best.km <= maxKm ? best.region : null;
}

/**
 * Ort von Hand hinzufügen.
 *
 * Der Grund: Aus einer gespeicherten Google-Liste lassen sich die Einträge nicht
 * auslesen. Wenn dort etwas dazukommt, muss es hier in wenigen Sekunden
 * nachtragbar sein — sonst ist die erkannte Änderung eine Sackgasse.
 *
 * Aus einem Google-Maps-Link werden Name und Koordinaten gezogen, die KI schätzt
 * die Aufenthaltsdauer, und der Tagesvorschlag kommt aus derselben Logik wie beim
 * Import. Übernommen wird erst auf Bestätigung.
 *
 * Wichtig für die Praxis: Ein aus der Maps-App geteilter Link enthält oft **keine**
 * Koordinate, nur den Namen. Genau daran ist das Hinzufügen bisher gescheitert.
 * Deshalb gibt es hier zwei gleichwertige Wege - Link einwerfen oder einfach den
 * Namen tippen -, und beide enden im selben Suchtreffer, den man vorher sieht.
 */
export function AddPlace({ onDone }: { onDone?: () => void }) {
  const app = useAppState();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [region, setRegion] = useState("");
  const [category, setCategory] = useState<SeedCategory>("view");
  const [duration, setDuration] = useState(60);
  const [priority, setPriority] = useState<"must" | "high" | "normal" | "optional">("normal");
  const [busy, setBusy] = useState<null | "link" | "search" | "ai">(null);
  const [message, setMessage] = useState<string | null>(null);
  /** Adresse des Suchtreffers, damit erkennbar ist, ob der richtige Ort gemeint war */
  const [found, setFound] = useState<string | null>(null);

  const plan = useMemo(() => planFor(app), [app]);
  const all = useMemo(() => resolveLocations(app, plan), [app, plan]);
  const regions = useMemo(
    () => [...new Set(SEED_LOCATIONS.map((l) => l.region))].sort(),
    [],
  );

  const suggestion = useMemo(
    () => (lat !== null && lng !== null
      ? suggestDay({ lat, lng, region, durationMin: duration }, all, app.variantId)
      : null),
    [lat, lng, region, duration, all, app.variantId],
  );
  const suggestedDay = suggestion?.day ?? null;
  const suggestedNr = suggestedDay
    ? plan.days.find((d) => d.blockId === suggestedDay)?.nr ?? null
    : null;

  function takePlace(place: { lat: number; lng: number; name: string | null; display?: string; source?: string }) {
    setLat(place.lat);
    setLng(place.lng);
    setFound(place.display || null);
    if (place.name && !name.trim()) setName(place.name);
    // Die Region bestimmt die Nähe-Schwelle und damit den Tagesvorschlag. Sie
    // aus dem nächsten bekannten Ort abzuleiten trifft sie zuverlässiger als
    // eine Auswahlliste, die man auf dem Handy gern überspringt.
    if (!region) {
      const guess = nearestRegion(place.lat, place.lng);
      if (guess) setRegion(guess);
    }
    setMessage(
      place.source === "osm"
        ? `Gefunden über OpenStreetMap: ${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}. Bitte kurz prüfen.`
        : `Koordinaten aus dem Link: ${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`,
    );
  }

  async function readLink() {
    if (!link.trim()) return;
    setBusy("link");
    setMessage(null);
    setFound(null);
    try {
      const result = await resolveLink(link);
      if (result.kind !== "place") {
        setMessage(
          result.kind === "saved-list"
            ? "Das ist der Link zur ganzen Liste, nicht zu einem einzelnen Ort. In Google Maps den Ort öffnen und dort auf Teilen."
            : "Aus diesem Link ließ sich kein einzelner Ort lesen.",
        );
        return;
      }
      takePlace(result.place);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Link ließ sich nicht lesen.");
    } finally {
      setBusy(null);
    }
  }

  /** Nur der Name. Der schnellste Weg unterwegs und der Rettungsanker für Links ohne Koordinate. */
  async function searchByName() {
    if (!name.trim()) return;
    setBusy("search");
    setMessage(null);
    setFound(null);
    try {
      takePlace(await geocodePlace(name));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Suche fehlgeschlagen.");
    } finally {
      setBusy(null);
    }
  }

  async function estimate() {
    if (!name.trim()) return;
    setBusy("ai");
    setMessage(null);
    try {
      const status = await enrichStatus();
      if (!status.configured) {
        setMessage("Keine KI hinterlegt. Dauer bitte selbst setzen.");
        return;
      }
      const [r] = await enrich([{ name: name.trim(), region: region || undefined }]);
      if (!r) {
        setMessage("Die KI konnte nichts schätzen.");
        return;
      }
      setDuration(r.durationMin);
      setCategory(r.category);
      setPriority(r.priority);
      setMessage(r.reason || `Geschätzt: ${r.durationMin} min.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Schätzung fehlgeschlagen.");
    } finally {
      setBusy(null);
    }
  }

  function save() {
    if (!name.trim()) return;
    addCustomLocation({
      name: name.trim(),
      region: region || "unbekannt",
      category,
      lat,
      lng,
      durationMin: duration,
      priority,
      day: suggestedDay,
      hint: "Selbst hinzugefügt",
    });
    setName(""); setLink(""); setLat(null); setLng(null); setFound(null);
    setRegion(""); setDuration(60); setPriority("normal"); setCategory("view");
    setMessage(
      suggestedNr
        ? `Übernommen und auf Tag ${suggestedNr} gelegt. Die Tagesrechnung ist aktualisiert.`
        : "Übernommen. Ohne Koordinate konnte kein Tag vorgeschlagen werden.",
    );
    onDone?.();
  }

  if (!open) {
    return (
      <button className="btn btn--primary btn--sm btn--block" onClick={() => setOpen(true)}>
        Ort hinzufügen
      </button>
    );
  }

  return (
    <div className="card">
      <div className="between">
        <div className="eyebrow">Ort hinzufügen</div>
        <button className="btn btn--sm btn--ghost" onClick={() => setOpen(false)}>Zu</button>
      </div>

      <label className="field" style={{ marginTop: 10 }}>
        <span>Google-Maps-Link des Ortes</span>
        <input
          type="text"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="In Maps auf Teilen, Link einfügen"
        />
      </label>
      <button
        className="btn btn--sm btn--block"
        disabled={busy !== null || link.trim() === ""}
        onClick={readLink}
      >
        {busy === "link" ? "Lese …" : "Link auslesen"}
      </button>

      <p className="dim" style={{ margin: "10px 0 0" }}>
        Teilt die Maps-App einen Link ohne Koordinate, wird darin nach dem Namen
        gesucht. Geht auch ganz ohne Link: Namen eintippen und suchen.
      </p>

      <label className="field" style={{ marginTop: 14 }}>
        <span>Name</span>
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setFound(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") void searchByName(); }}
          placeholder="z. B. Kiyomizu-dera oder 清水寺"
        />
      </label>
      <button
        className="btn btn--sm btn--block"
        disabled={busy !== null || name.trim() === ""}
        onClick={searchByName}
      >
        {busy === "search" ? "Suche …" : "Ort über den Namen finden"}
      </button>
      {found && (
        <p className="dim" style={{ margin: "8px 0 0" }}>Treffer: {found}</p>
      )}

      <label className="field">
        <span>Region</span>
        <select value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">Region wählen</option>
          {regions.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>

      <label className="field">
        <span>Aufenthalt: {duration} min</span>
        <input
          type="range" min={0} max={300} step={15}
          value={Math.min(300, duration)}
          onChange={(e) => setDuration(Number(e.target.value))}
          style={{ padding: 0, minHeight: 34, accentColor: "var(--vermilion)" }}
        />
      </label>

      <label className="field">
        <span>Wichtigkeit</span>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as typeof priority)}
        >
          <option value="must">Muss</option>
          <option value="high">Hoch</option>
          <option value="normal">Normal</option>
          <option value="optional">Optional</option>
        </select>
      </label>

      <button
        className="btn btn--sm btn--block"
        disabled={busy !== null || name.trim() === ""}
        onClick={estimate}
      >
        {busy === "ai" ? "Schätze …" : "Dauer von der KI schätzen lassen"}
      </button>

      <div className="food__meta" style={{ marginTop: 12 }}>
        {lat !== null
          ? <Chip tone="ok">Koordinate gesetzt</Chip>
          : <Chip tone="warn">Ohne Koordinate nicht planbar</Chip>}
        {suggestedNr && <Chip tone="indigo">Vorschlag: Tag {suggestedNr}</Chip>}
        {suggestion && suggestion.day && (
          <Chip tone="ghost">{suggestion.confidence}</Chip>
        )}
      </div>

      {suggestion?.reasons?.[0] && (
        <p className="dim" style={{ margin: "8px 0 0" }}>{suggestion.reasons[0]}</p>
      )}

      <button
        className="btn btn--primary btn--sm btn--block"
        style={{ marginTop: 12 }}
        disabled={name.trim() === ""}
        onClick={save}
      >
        Übernehmen
      </button>

      {message && <p className="muted" style={{ marginTop: 10 }}>{message}</p>}
    </div>
  );
}
