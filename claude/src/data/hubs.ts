/**
 * Koordinaten der Transport-Knoten. Nur echte Positionen, damit die
 * Gesamtkarte geografisch korrekt bleibt und keine Linie geschönt wird.
 * Unbekannte Namen werden bewusst nicht geraten, sondern weggelassen.
 */
export const HUBS: Record<string, { lat: number; lng: number }> = {
  "Haneda (HND)": { lat: 35.5494, lng: 139.7798 },
  "Shinagawa": { lat: 35.6285, lng: 139.7387 },
  "Shin-Osaka": { lat: 34.7332, lng: 135.5003 },
  "Hotel Osaka": { lat: 34.7025, lng: 135.4959 },
  "Osaka Hotel": { lat: 34.7025, lng: 135.4959 },
  "Osaka": { lat: 34.7025, lng: 135.4959 },
  "Namba / Umeda": { lat: 34.6850, lng: 135.5010 },
  "Okayama": { lat: 34.6664, lng: 133.9180 },
  "Uno Port": { lat: 34.4903, lng: 133.9500 },
  "Teshima Ieura": { lat: 34.4869, lng: 134.0947 },
  "Kii-Katsuura": { lat: 33.6294, lng: 135.9414 },
  "Nachi-Wasserfall": { lat: 33.6692, lng: 135.8900 },
  "Nara": { lat: 34.6851, lng: 135.8048 },
  "Nara Hotel": { lat: 34.6800, lng: 135.8300 },
  "Nara-Park": { lat: 34.6851, lng: 135.8430 },
  "Kyoto": { lat: 34.9858, lng: 135.7588 },
  "Higashiyama / Arashiyama": { lat: 35.0000, lng: 135.7500 },
  "Ine": { lat: 35.6728, lng: 135.2861 },
  "Kinosaki Onsen": { lat: 35.6250, lng: 134.8139 },
  "Gifu (Monet's Pond)": { lat: 35.6250, lng: 136.8958 },
  "Gifu": { lat: 35.4233, lng: 136.7606 },
  "Gifu-Hashima": { lat: 35.3153, lng: 136.6864 },
  "Nagoya": { lat: 35.1709, lng: 136.8815 },
  "Ghibli Park (Linimo)": { lat: 35.1800, lng: 137.0789 },
  "Ghibli Park": { lat: 35.1800, lng: 137.0789 },
  "Nagano": { lat: 36.6431, lng: 138.1886 },
  "Jigokudani": { lat: 36.7329, lng: 138.4622 },
  "Yudanaka": { lat: 36.7450, lng: 138.4236 },
  "Yudanaka / Jigokudani": { lat: 36.7450, lng: 138.4236 },
  "Hottarakashi Onsen": { lat: 35.7292, lng: 138.7292 },
  "Kawaguchiko": { lat: 35.5000, lng: 138.7550 },
  "Fuji-Umland": { lat: 35.4700, lng: 138.7700 },
  "Hakone": { lat: 35.2328, lng: 139.1061 },
  "Kamakura": { lat: 35.3194, lng: 139.5503 },
  "Yokohama": { lat: 35.4658, lng: 139.6222 },
  "Tokio": { lat: 35.6812, lng: 139.7671 },
  "Tokio Hotel": { lat: 35.6900, lng: 139.7000 },
  "Shibuya / Mitaka": { lat: 35.6700, lng: 139.6400 },
  "Asakusa / Ginza": { lat: 35.6900, lng: 139.7800 },
};

export function hub(name: string): { lat: number; lng: number } | null {
  return HUBS[name] ?? null;
}
