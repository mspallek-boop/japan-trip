import { useEffect, useState } from "react";
import { TodayView } from "./views/Today";
import { TripView } from "./views/Trip";
import { MapViewPage } from "./views/Map";
import { PlacesView } from "./views/Places";
import { MoreView } from "./views/More";
import { useListDrift, useListWatch } from "./lib/listWatch";
import { startCloudSync } from "./lib/cloud";

type Tab = "today" | "trip" | "map" | "places" | "more";

const TAB_KEY = "japan-tab";
const SCROLL_KEY = "japan-scroll";

/** Zuletzt offener Tab, damit ein Reload nicht auf „Heute" zurückspringt. */
function initialTab(): Tab {
  try {
    const t = sessionStorage.getItem(TAB_KEY);
    if (t && ["today", "trip", "map", "places", "more"].includes(t)) return t as Tab;
  } catch { /* privater Modus o. Ä.: Standard */ }
  return "today";
}

/**
 * Die fünf Symbole aus `assets/dashboard-symbols-jp`, auf 128 px gebracht.
 * Ein zusammenhängender Satz im gleichen Stil wie das Torii: Sonnenaufgang,
 * Shinkansen, Origami-Karte, Torii, Familienwappen.
 */
const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: "today", label: "Heute", icon: "/icons/heute.png" },
  { id: "trip", label: "Reise", icon: "/icons/reise.png" },
  { id: "map", label: "Karte", icon: "/icons/karte.png" },
  { id: "places", label: "Orte", icon: "/icons/orte.png" },
  { id: "more", label: "Mehr", icon: "/icons/mehr.png" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [mapDay, setMapDay] = useState<number | null>(null);

  // Fragt den Zustand der geteilten Liste selbstständig ab.
  useListWatch();
  const drift = useListDrift();

  // Geteilte Synchronisation: einmal beim Start anwerfen. Fällt die Route weg,
  // bleibt die App rein lokal nutzbar.
  useEffect(() => { startCloudSync(); }, []);

  // Tab merken, damit ein Reload dort bleibt, wo man war.
  useEffect(() => {
    try { sessionStorage.setItem(TAB_KEY, tab); } catch { /* egal */ }
  }, [tab]);

  // Scroll-Position über den Reload halten: laufend leise sichern, einmal beim
  // Start wiederherstellen (nach dem ersten Render, wenn der Inhalt steht).
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";

    let y = 0;
    try { y = Number(sessionStorage.getItem(SCROLL_KEY)) || 0; } catch { /* egal */ }

    /**
     * Solange wiederhergestellt wird, darf nicht gespeichert werden. Sonst
     * überschreibt der erste, noch zu kurze Renderdurchgang die gemerkte
     * Position mit dem, was gerade maximal möglich war — und der Rest der
     * Seite ist verloren, sobald der Inhalt nachlädt.
     */
    let restoring = y > 0;
    let raf = 0;

    const save = () => {
      if (restoring) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        try { sessionStorage.setItem(SCROLL_KEY, String(window.scrollY)); } catch { /* egal */ }
      });
    };

    // Fasst der Nutzer die Seite selbst an, hat er das letzte Wort.
    const stop = () => { restoring = false; };

    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    // Auch der Zug am Scrollbalken mit der Maus ist eine Nutzerabsicht.
    window.addEventListener("pointerdown", stop, { passive: true });

    if (restoring) {
      // Der Inhalt lädt asynchron nach (Cloud-Abgleich), die Seite wächst also
      // noch. Bis zu einer Sekunde lang nachziehen, dann aufgeben.
      const until = Date.now() + 1000;
      const restore = () => {
        if (!restoring) return;
        // Nur nach UNTEN nachziehen. Ist der Nutzer bereits weiter als das Ziel,
        // hat er selbst gescrollt — ihn dann zurückzureißen wäre ein Kampf.
        if (window.scrollY >= y) { restoring = false; return; }
        window.scrollTo(0, y);
        if (Date.now() < until && window.scrollY < y) requestAnimationFrame(restore);
        else restoring = false;
      };
      requestAnimationFrame(restore);
    }

    return () => {
      window.removeEventListener("scroll", save);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
      window.removeEventListener("pointerdown", stop);
    };
  }, []);

  function openDayOnMap(day: number) {
    setMapDay(day);
    setTab("map");
  }

  return (
    <div className="app">
      <nav className="nav" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <button
            key={t.id}
            className="nav__item"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => {
              setTab(t.id);
              if (t.id !== "map") setMapDay(null);
              window.scrollTo(0, 0);
            }}
          >
            <img className="nav__glyph" src={t.icon} alt="" width={26} height={26} />
            {t.label}
            {t.id === "more" && drift.delta !== 0 && (
              <span className="nav__dot" aria-label={`${Math.abs(drift.delta)} Änderungen in der Liste`} />
            )}
          </button>
        ))}
      </nav>

      <div className="app__main">
        <header className="topbar">
          <span className="topbar__brand">Japan 2026</span>
          <span className="topbar__spacer" aria-hidden="true">
            <span className="mini-truck">
              <span className="mini-truck__runner">
                <span className="mini-truck__dust mini-truck__dust--one" />
                <span className="mini-truck__dust mini-truck__dust--two" />
                <img src="/icons/reise.png" alt="" width={24} height={24} />
              </span>
            </span>
          </span>
        </header>

        <main>
          {tab === "today" && (
            <TodayView onOpenDay={openDayOnMap} onOpenSync={() => setTab("more")} />
          )}
          {tab === "trip" && <TripView />}
          {tab === "map" && <MapViewPage initialDay={mapDay} />}
          {tab === "places" && <PlacesView />}
          {tab === "more" && <MoreView />}
        </main>
      </div>
    </div>
  );
}
