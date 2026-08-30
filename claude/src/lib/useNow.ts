import { useEffect, useState } from "react";
import { subscribeToTokyoDay, tokyoMinutes, tripPosition, type TripPosition } from "./time";

/**
 * Liefert den aktuellen Reisetag und die Uhrzeit in Tokio und hält beides
 * aktuell — auch wenn die Seite über Nacht offen bleibt oder das iPhone die
 * Seite nur eingefroren im Hintergrund hatte.
 */
export function useTokyoNow(): { pos: TripPosition; minutes: number } {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const offDay = subscribeToTokyoDay(() => setTick((t) => t + 1));
    // Die Uhrzeit steuert Tageslicht-Hinweise und Vorschläge, deshalb öfter.
    const timer = window.setInterval(() => setTick((t) => t + 1), 60_000);
    const onFocus = () => setTick((t) => t + 1);
    window.addEventListener("focus", onFocus);
    return () => {
      offDay();
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  void tick;
  return { pos: tripPosition(), minutes: tokyoMinutes() };
}
