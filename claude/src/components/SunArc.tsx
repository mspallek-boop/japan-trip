/**
 * Der Sonnenbogen des Tages.
 *
 * Zwei Zahlen (Aufgang, Untergang) sagen nicht, wo man gerade steht. Der Bogen
 * schon: Man sieht auf einen Blick, wie viel Licht schon weg ist und wie viel
 * noch kommt — die eigentliche Frage, wenn abends noch drei Fotospots offen sind.
 *
 * Die goldene Stunde ist eingezeichnet, weil sie für diese Reise der Grund ist,
 * überhaupt auf die Uhr zu schauen.
 */

import { formatMinutes } from "../lib/time";
import { goldenHourStart, type SunTimes } from "../lib/sun";

function hhmm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * Punkt auf dem Halbbogen für einen Fortschritt 0..1.
 * t=0 ist der Aufgang links am Horizont, t=1 der Untergang rechts,
 * t=0.5 der Höchststand oben in der Mitte.
 */
function pointAt(t: number, w: number, h: number, pad: number) {
  // Winkel läuft von π (links) über π/2 (oben) nach 0 (rechts).
  const a = Math.PI * (1 - Math.min(1, Math.max(0, t)));
  const rx = (w - pad * 2) / 2;
  const ry = h - pad;
  return {
    x: +(w / 2 + Math.cos(a) * rx).toFixed(2),
    y: +(h - ry * Math.sin(a)).toFixed(2),
  };
}

export function SunArc({
  sun, nowMin, live,
}: {
  sun: SunTimes;
  /** Aktuelle Uhrzeit in Minuten seit Mitternacht (Tokio). */
  nowMin: number;
  /** Ist das der echte heutige Tag? Nur dann wird die Live-Position gezeigt. */
  live: boolean;
}) {
  const W = 320, H = 104, PAD = 16;
  const progress = sun.daylightMin > 0 ? (nowMin - sun.sunrise) / sun.daylightMin : 0;
  const inDay = live && progress >= 0 && progress <= 1;

  // Bogen als Pfad
  const a = pointAt(0, W, H, PAD);
  const b = pointAt(1, W, H, PAD);
  const rx = (W - PAD * 2) / 2;
  const ry = H - PAD;
  const arc = `M ${a.x} ${a.y} A ${rx} ${ry} 0 0 1 ${b.x} ${b.y}`;

  // Goldene Stunde als eigener Abschnitt am Ende des Bogens
  const goldT = sun.daylightMin > 0
    ? (goldenHourStart(sun) - sun.sunrise) / sun.daylightMin
    : 1;
  const g = pointAt(goldT, W, H, PAD);
  const goldArc = `M ${g.x} ${g.y} A ${rx} ${ry} 0 0 1 ${b.x} ${b.y}`;

  const pos = pointAt(progress, W, H, PAD);

  const restLicht = Math.round(sun.sunset - nowMin);
  const bisAufgang = Math.round(sun.sunrise - nowMin);

  /** Ein Satz, der sagt, was die Grafik bedeutet. */
  const lage =
    !live ? `${formatMinutes(Math.round(sun.daylightMin))} Tageslicht`
    : progress < 0 ? `Sonnenaufgang in ${formatMinutes(Math.max(0, bisAufgang))}`
    : progress > 1 ? "Die Sonne ist unter"
    : restLicht <= 60 ? `Goldene Stunde — noch ${formatMinutes(Math.max(0, restLicht))} Licht`
    : `Noch ${formatMinutes(restLicht)} Tageslicht`;

  return (
    <div className="sunarc">
      <svg
        className="sunarc__svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          `Sonnenverlauf: Aufgang ${hhmm(sun.sunrise)}, Untergang ${hhmm(sun.sunset)}` +
          // Am nicht-heutigen Tag sagt `lage` bereits die Tageslänge — dann
          // nicht zweimal dasselbe vorlesen.
          (live ? `. ${lage}` : `, ${formatMinutes(Math.round(sun.daylightMin))} Tageslicht`) + "."
        }
      >
        <defs>
          <linearGradient id="sunarc-sky" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="var(--sakura-soft)" stopOpacity="0.15" />
            <stop offset="100%" stopColor="var(--sakura-soft)" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* Fläche unter dem Bogen: der helle Teil des Tages */}
        <path d={`${arc} L ${b.x} ${H} L ${a.x} ${H} Z`} fill="url(#sunarc-sky)" />
        {/* Horizont */}
        <line x1="4" y1={H - 0.5} x2={W - 4} y2={H - 0.5} className="sunarc__horizon" />
        {/* Der Tagbogen */}
        <path d={arc} className="sunarc__path" />
        {/* Die letzte Stunde Licht */}
        <path d={goldArc} className="sunarc__golden" />

        {/* Auf- und Untergang als Marken auf dem Horizont */}
        <circle cx={a.x} cy={a.y} r="3.5" className="sunarc__end" />
        <circle cx={b.x} cy={b.y} r="3.5" className="sunarc__end" />

        {inDay && (
          <g className="sunarc__now" transform={`translate(${pos.x} ${pos.y})`}>
            <circle r="9" className="sunarc__glow" />
            <circle r="5.5" className="sunarc__sun" />
          </g>
        )}
      </svg>

      <div className="sunarc__scale" aria-hidden="true">
        <span>↑ {hhmm(sun.sunrise)}</span>
        <span className="sunarc__mid">{lage}</span>
        <span>{hhmm(sun.sunset)} ↓</span>
      </div>
    </div>
  );
}
