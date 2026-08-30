import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./app.css";
import { resumeTracking } from "./lib/position";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Standort ohne erneutes Nachfragen fortsetzen, falls früher schon erlaubt.
void resumeTracking();

/**
 * Nach einem neuen Deploy zeigt ein alter Cache auf Chunk-Dateien, die es nicht
 * mehr gibt. Der SPA-Fallback liefert dann index.html mit falschem MIME-Typ und
 * die Ansicht bliebe leer. Einmal hart neu laden löst das sauber; das Flag
 * verhindert eine Endlosschleife, falls der Fehler eine andere Ursache hat.
 */
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  if (sessionStorage.getItem("chunk-reloaded") === "1") return;
  sessionStorage.setItem("chunk-reloaded", "1");
  window.location.reload();
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Offlinebetrieb ist ein Bonus, kein harter Fehler. */
    });
  });
}
