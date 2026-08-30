/**
 * Das Wetter eines Reisetags, in einer Zeile.
 *
 * Der wichtigste Teil ist nicht die Temperatur, sondern das Etikett davor:
 * „Vorhersage" oder „Klimamittel". Zwei Wochen vor der Reise gibt es keine
 * Prognose — und ein Reisebegleiter, der so tut, als hätte er eine, ist
 * schlimmer als einer, der schweigt.
 */

import { Chip } from "./ui";
import { describeCode, isWet, type WeatherState } from "../lib/weather";

function alter(fetchedAt: string): string | null {
  const h = (Date.now() - Date.parse(fetchedAt)) / 3_600_000;
  if (!Number.isFinite(h) || h < 6) return null;
  if (h < 48) return `Stand vor ${Math.round(h)} h`;
  return `Stand vor ${Math.round(h / 24)} Tagen`;
}

export function WeatherLine({ state }: { state: WeatherState }) {
  const { data, loading, failed } = state;

  if (loading && !data) {
    return <Chip tone="ghost">Wetter wird geholt …</Chip>;
  }
  if (!data) {
    return (
      <Chip tone="ghost">
        {failed ? "Wetter gerade nicht erreichbar" : "Kein Wetter für diesen Ort"}
      </Chip>
    );
  }

  const w = describeCode(data.code);
  const nass = isWet(data);
  const stand = alter(data.fetchedAt);

  return (
    <>
      {data.kind === "forecast" ? (
        <Chip tone={nass ? "warn" : "ok"}>
          {w.glyph} {w.label} · {Math.round(data.tempMax)}° / {Math.round(data.tempMin)}°
        </Chip>
      ) : (
        // Klimamittel bekommt bewusst einen neutralen Ton: Es ist keine Aussage
        // über diesen Tag, sondern über diese Jahreszeit.
        <Chip tone="ghost">
          Klimamittel {Math.round(data.tempMax)}° / {Math.round(data.tempMin)}°
        </Chip>
      )}

      {data.kind === "climate" && (
        <Chip tone="ghost">
          keine Vorhersage
          {data.basedOnYears ? ` · ${data.basedOnYears} Vorjahre` : ""}
        </Chip>
      )}

      {data.kind === "forecast" && data.rainChance !== null && data.rainChance >= 20 && (
        <Chip tone={nass ? "warn" : "ghost"}>{data.rainChance} % Regen</Chip>
      )}

      {data.kind === "climate" && data.precipitationMm !== null && data.precipitationMm >= 3 && (
        <Chip tone="ghost">um diese Zeit oft nass</Chip>
      )}

      {stand && <Chip tone="ghost">{stand}</Chip>}
    </>
  );
}
