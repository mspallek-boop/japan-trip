import { useMemo, useState } from "react";
import { useAppState } from "../lib/store";
import { CATEGORY_GLYPH, CATEGORY_LABEL, resolveLocations } from "../lib/trip";
import { LocationSheet } from "../components/LocationSheet";
import { Chip, Empty } from "../components/ui";
import { usePosition } from "../lib/position";
import { PositionBanner } from "../components/PositionBanner";
import { formatKm, haversineKm } from "../lib/geo";
import { SEED_LOCATIONS, type SeedCategory } from "../data/locations";
import { LIST_FOOD_META } from "../data/food";
import { VARIANTS } from "../data/itinerary";
import { planFor } from "../lib/plan";

type Group = "all" | "open" | "done" | "skipped" | "favorites" | "food" | "unresolved" | "excluded";

const GROUPS: Array<{ id: Group; label: string }> = [
  { id: "all", label: "Alle" },
  { id: "open", label: "Offen" },
  { id: "done", label: "Erledigt" },
  { id: "skipped", label: "Übersprungen" },
  { id: "favorites", label: "Favoriten" },
  { id: "food", label: "Food" },
  { id: "unresolved", label: "Ohne Koordinate" },
  { id: "excluded", label: "Nicht eingeplant" },
];

const CATEGORIES: SeedCategory[] = [
  "temple", "nature", "museum", "food", "view", "shopping", "transport", "stay",
];

export function PlacesView() {
  const app = useAppState();
  const plan = useMemo(
    () => planFor(app),
    [app],
  );
  const all = useMemo(() => resolveLocations(app, plan), [app, plan]);
  const dayNr = (block: number) => plan.days.find((d) => d.blockId === block)?.nr ?? block;
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<Group>("all");
  const [cat, setCat] = useState<SeedCategory | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [nearFirst, setNearFirst] = useState(false);
  const { position } = usePosition();

  const regions = useMemo(
    () => [...new Set(SEED_LOCATIONS.map((l) => l.region))].sort(),
    [],
  );
  const [region, setRegion] = useState<string>("");

  const distanceOf = (l: { lat: number | null; lng: number | null }) =>
    position && l.lat !== null && l.lng !== null
      ? haversineKm(position.lat, position.lng, l.lat, l.lng)
      : null;

  const list = all.filter((l) => {
    if (q) {
      const needle = q.toLowerCase();
      if (!l.name.toLowerCase().includes(needle) &&
          !l.region.toLowerCase().includes(needle) &&
          !(l.short ?? "").toLowerCase().includes(needle) &&
          !(l.hint ?? "").toLowerCase().includes(needle) &&
          !(l.note ?? "").toLowerCase().includes(needle)) return false;
    }
    if (region && l.region !== region) return false;
    if (cat && l.category !== cat) return false;
    switch (group) {
      case "open": return l.state === "planned" || l.state === "next";
      case "done": return l.state === "done";
      case "skipped": return l.state === "skipped";
      case "favorites": return l.favorite;
      case "food": return l.category === "food" || LIST_FOOD_META[l.id] !== undefined;
      case "unresolved": return l.lat === null;
      case "excluded": return l.excluded;
      default: return true;
    }
  });

  if (nearFirst && position) {
    list.sort((a, b) => (distanceOf(a) ?? Infinity) - (distanceOf(b) ?? Infinity));
  }

  const selectedLoc = selected ? all.find((l) => l.id === selected) ?? null : null;
  const doneCount = all.filter((l) => l.state === "done").length;

  return (
    <div className="page">
      <div className="eyebrow" style={{ marginTop: 16 }}>
        {SEED_LOCATIONS.length} Orte aus der Liste
        {app.customLocations.length > 0 && ` + ${app.customLocations.length} eigene`}
      </div>
      <h1 className="h1">Ortsbestand</h1>
      <p className="muted" style={{ margin: "2px 0 12px" }}>
        {doneCount} erledigt. Nicht alle passen in {plan.days.length} Tage — das ist Absicht.
      </p>

      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Suchen: Name, Region, Notiz"
        aria-label="Orte durchsuchen"
      />

      <div className="filters" style={{ marginTop: 8 }}>
        {GROUPS.map((g) => (
          <Chip key={g.id} tone={group === g.id ? "red" : "ghost"}
            onClick={() => setGroup(g.id)} pressed={group === g.id}>
            {g.label}
          </Chip>
        ))}
      </div>

      <div className="filters">
        {CATEGORIES.map((c) => (
          <Chip key={c} tone={cat === c ? "indigo" : "ghost"}
            onClick={() => setCat(cat === c ? null : c)} pressed={cat === c}>
            {CATEGORY_GLYPH[c]} {CATEGORY_LABEL[c]}
          </Chip>
        ))}
      </div>

      <label className="field" style={{ marginTop: 4 }}>
        <span className="sr-only">Region</span>
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region filtern">
          <option value="">Alle Regionen</option>
          {regions.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>

      <PositionBanner compact />

      <div className="between">
        <p className="dim" style={{ margin: 0 }}>{list.length} Treffer</p>
        {position && (
          <Chip tone={nearFirst ? "red" : "ghost"} onClick={() => setNearFirst((v) => !v)}>
            Nächste zuerst
          </Chip>
        )}
      </div>

      {list.length === 0 ? (
        <Empty>Nichts gefunden.</Empty>
      ) : (
        <div className="card">
          {list.map((l) => (
            <div key={l.id} className={`goal${l.state === "done" ? " goal--done" : ""}${l.state === "skipped" ? " goal--skipped" : ""}`}>
              <span className={`seal seal--sm${l.state === "done" ? " seal--done" : (l.excluded || l.state === "skipped") ? " seal--muted" : ""}`} aria-hidden>
                {l.state === "done" ? "✓" : CATEGORY_GLYPH[l.category]}
              </span>
              <div className="grow">
                <button className="goal__name" onClick={() => setSelected(l.id)}
                  style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", width: "100%" }}>
                  {l.name}
                </button>
                <div className="dim">
                  {l.id} · {l.region}
                  {l.day
                    ? ` · Tag ${dayNr(l.day)}`
                    : l.droppedWithDay
                      ? " · Tag gestrichen"
                      : ` · nicht in ${VARIANTS[app.variantId].name}`}
                </div>
                <div className="food__meta">
                  {l.state === "skipped" && <Chip tone="ghost">Übersprungen</Chip>}
                  {l.favorite && <Chip tone="pink">★</Chip>}
                  {l.locked && <Chip tone="indigo">Manuell</Chip>}
                  {l.lat === null && <Chip tone="warn">Koordinate ungeklärt</Chip>}
                  {l.droppedWithDay && <Chip tone="warn">Tag gestrichen</Chip>}
                  {l.id.startsWith("usr-") && <Chip tone="pink">Eigener Ort</Chip>}
                  {l.priority === "must" && <Chip tone="red">Muss</Chip>}
                  {(() => {
                    const km = distanceOf(l);
                    return km !== null ? <Chip tone="indigo">{formatKm(km)}</Chip> : null;
                  })()}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedLoc && (
        <LocationSheet loc={selectedLoc} variantId={app.variantId} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
