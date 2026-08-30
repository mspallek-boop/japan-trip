import type { ReactNode } from "react";
import type { TransportSegment } from "../data/itinerary";
import { MODE_LABEL } from "../lib/trip";
import { formatMinutes } from "../lib/time";

export function Chip({ tone = "ghost", children, onClick, pressed }: {
  tone?: "ghost" | "red" | "pink" | "indigo" | "ok" | "warn" | "plain";
  children: ReactNode;
  onClick?: () => void;
  pressed?: boolean;
}) {
  const cls = `chip ${tone === "plain" ? "" : `chip--${tone}`}${onClick ? " chip--button" : ""}`;
  if (!onClick) return <span className={cls}>{children}</span>;
  return (
    <button type="button" className={cls} onClick={onClick} aria-pressed={pressed}>
      {children}
    </button>
  );
}

export function Stress({ level }: { level: number }) {
  return (
    <span className="stress" aria-label={`Belastung ${level} von 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= level ? "on" : undefined} />
      ))}
    </span>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="progressbar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

const MODE_GLYPH: Record<TransportSegment["mode"], string> = {
  shinkansen: "🚄",
  "limited-express": "🚆",
  "regional-rail": "🚉",
  metro: "Ⓜ",
  car: "🚗",
  ferry: "⛴",
  walk: "🚶",
  airport: "✈",
};

const BOOKING_LABEL: Record<TransportSegment["bookingState"], string> = {
  open: "Buchung offen",
  planned: "Vorgemerkt",
  booked: "Gebucht",
  "not-needed": "Keine Buchung nötig",
};

export function TransportCard({ segment }: { segment: TransportSegment }) {
  const cls =
    segment.mode === "car" ? "transport transport--car"
    : segment.mode === "ferry" ? "transport transport--ferry"
    : segment.mode === "walk" ? "transport transport--walk"
    : "transport";
  return (
    <div className={cls}>
      <div className="between">
        <span className="eyebrow" style={{ color: "var(--ink-3)" }}>
          {MODE_GLYPH[segment.mode]} {MODE_LABEL[segment.mode]}
        </span>
        {segment.durationMin && <span className="dim">{formatMinutes(segment.durationMin)}</span>}
      </div>
      <div className="transport__route">
        {segment.from}<span className="transport__arrow">→</span>{segment.to}
      </div>
      <div className="food__meta">
        <Chip tone={segment.bookingState === "booked" ? "ok" : segment.bookingState === "open" && segment.reservationRequired ? "warn" : "ghost"}>
          {BOOKING_LABEL[segment.bookingState]}
        </Chip>
        {segment.reservationRequired && <Chip tone="warn">Reservierung nötig</Chip>}
        {segment.conditional && <Chip tone="pink">Hängt an der Landezeit</Chip>}
        {segment.mode === "car" && <Chip tone="ghost">Gepäck bleibt im Auto</Chip>}
        {(segment.mode === "shinkansen" || segment.mode === "limited-express") && (
          <Chip tone="ghost">Puffer 20 min</Chip>
        )}
      </div>
      {segment.notes.map((n, i) => (
        <p key={i} className="dim" style={{ margin: "7px 0 0" }}>{n}</p>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card card--flat"><p className="dim" style={{ margin: 0 }}>{children}</p></div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="between" style={{ marginTop: 26, marginBottom: 8 }}>
      <h2 className="h2" style={{ margin: 0 }}>{children}</h2>
      {action}
    </div>
  );
}
