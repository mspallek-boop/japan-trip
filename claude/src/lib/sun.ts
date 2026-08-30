/**
 * Sonnenstand für den jeweiligen Ort und Tag.
 *
 * Die alte Schätzung war eine Gerade („17:05, täglich eine Minute früher") und
 * kannte keinen Sonnenaufgang. Für eine Reise, die von Osaka (135,5° O) bis
 * Tokio (139,8° O) und von Wakayama (33,6° N) bis Nagano (36,7° N) reicht, ist
 * das zu grob: Allein die 4,3° Längenunterschied sind rund 17 Minuten, und im
 * Norden wird der Tag Ende Oktober spürbar kürzer.
 *
 * Deshalb die übliche NOAA-Näherung. Sie ist ein paar Zeilen lang, kommt ohne
 * Bibliothek aus und funktioniert offline.
 *
 * Gemessene Abweichung gegen veröffentlichte Zeiten für unsere Orte: −4 bis
 * +1 Minute (Aufgang meist unter einer Minute, Untergang bis vier zu früh).
 * Für „wann wird es dunkel" ist das reichlich; als Grundlage für einen
 * Fährfahrplan wäre es das nicht.
 */

import { dayDiff } from "./time";

/** Japan hat keine Sommerzeit; die Zeitzone ist das ganze Jahr UTC+9. */
const JST_OFFSET_MIN = 9 * 60;

const RAD = Math.PI / 180;

/**
 * Höhenwinkel der Sonnenmitte für die jeweilige Definition, in Grad unter dem
 * Zenit. 90,833° enthält die übliche Korrektur für Refraktion und Sonnenradius.
 */
const ZENITH = {
  /** Ober- bzw. Unterkante berührt den Horizont */
  official: 90.833,
  /** Bürgerliche Dämmerung: draußen ist es ohne Licht noch/schon nutzbar hell */
  civil: 96,
} as const;

function dayOfYear(iso: string): number {
  const y = +iso.slice(0, 4);
  return dayDiff(`${y}-01-01`, iso) + 1;
}

/**
 * Zeitgleichung und Deklination, nach NOAA.
 * `eqTime` in Minuten, `decl` im Bogenmaß.
 *
 * `hourUtc` ist die Tagesstunde, für die gerechnet wird. Beide Größen ändern
 * sich im Lauf eines Tages genug, dass die Rechnung auf die Tagesmitte bezogen
 * um mehrere Minuten danebenliegt; die Aufrufer verfeinern deshalb einmal mit
 * der geschätzten Ereigniszeit.
 */
function solarTerms(iso: string, hourUtc = 12): { eqTime: number; decl: number } {
  const y = +iso.slice(0, 4);
  const daysInYear = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
  const g = ((2 * Math.PI) / daysInYear) * (dayOfYear(iso) - 1 + (hourUtc - 12) / 24);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));

  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);

  return { eqTime, decl };
}

export interface SunTimes {
  /** Alle Zeiten als Minuten seit Mitternacht Ortszeit (Asia/Tokyo). */
  sunrise: number;
  sunset: number;
  solarNoon: number;
  /** Beginn der bürgerlichen Dämmerung am Morgen */
  dawn: number;
  /** Ende der bürgerlichen Dämmerung am Abend */
  dusk: number;
  /** Tageslänge in Minuten */
  daylightMin: number;
  /** Geht die Sonne an diesem Tag gar nicht auf oder unter? In Japan nie. */
  polar: boolean;
}

/**
 * Sonnenzeiten für einen Ort. `lat`/`lng` in Grad, Ost und Nord positiv.
 */
export function sunTimes(iso: string, lat: number, lng: number): SunTimes {
  /** Halbe Tagbogenlänge in Minuten für einen Zenitwinkel und eine Deklination. */
  function halfArc(zenithDeg: number, decl: number): number | null {
    const cosH =
      (Math.cos(zenithDeg * RAD) - Math.sin(lat * RAD) * Math.sin(decl)) /
      (Math.cos(lat * RAD) * Math.cos(decl));
    // Außerhalb [-1,1] geht die Sonne an diesem Tag nicht über/unter die Grenze.
    if (cosH > 1 || cosH < -1) return null;
    return (Math.acos(cosH) / RAD) * 4;
  }

  /** Lokale Minuten in UTC-Stunden, für die Verfeinerung der Sonnenterme. */
  const toUtcHour = (localMin: number) => (localMin - JST_OFFSET_MIN) / 60;

  /**
   * Ein Ereignis (Auf- oder Untergang) bestimmen: erst grob mit den Termen der
   * Tagesmitte, dann einmal mit den Termen zur geschätzten Ereigniszeit
   * nachrechnen. Der eine Durchgang bringt die Abweichung von mehreren Minuten
   * auf unter eine.
   */
  function event(zenithDeg: number, dir: -1 | 1): number | null {
    let terms = solarTerms(iso);
    let noon = 720 - 4 * lng - terms.eqTime + JST_OFFSET_MIN;
    let arc = halfArc(zenithDeg, terms.decl);
    if (arc === null) return null;

    for (let i = 0; i < 2; i++) {
      const guess = noon + dir * arc;
      terms = solarTerms(iso, toUtcHour(guess));
      noon = 720 - 4 * lng - terms.eqTime + JST_OFFSET_MIN;
      const next = halfArc(zenithDeg, terms.decl);
      if (next === null) return null;
      arc = next;
    }
    return noon + dir * arc;
  }

  const noonTerms = solarTerms(iso, toUtcHour(720 - 4 * lng + JST_OFFSET_MIN));
  const solarNoon = 720 - 4 * lng - noonTerms.eqTime + JST_OFFSET_MIN;

  const rise = event(ZENITH.official, -1);
  const set = event(ZENITH.official, 1);
  const polar = rise === null || set === null;

  const sunrise = rise ?? solarNoon;
  const sunset = set ?? solarNoon;
  const haCivil = halfArc(ZENITH.civil, noonTerms.decl);

  return {
    sunrise,
    sunset,
    solarNoon,
    dawn: haCivil === null ? sunrise : solarNoon - haCivil,
    dusk: haCivil === null ? sunset : solarNoon + haCivil,
    daylightMin: polar ? 0 : sunset - sunrise,
    polar,
  };
}

/**
 * Wo steht die Sonne gerade, als Anteil zwischen Aufgang (0) und Untergang (1)?
 * Vor dem Aufgang negativ, nach dem Untergang über 1 — die Grafik schneidet das
 * selbst ab, aber die Richtung bleibt so ablesbar.
 */
export function sunProgress(nowMin: number, s: SunTimes): number {
  if (s.daylightMin <= 0) return 0;
  return (nowMin - s.sunrise) / s.daylightMin;
}

/** Steht die Sonne gerade über dem Horizont? */
export function isDaylight(nowMin: number, s: SunTimes): boolean {
  return nowMin >= s.sunrise && nowMin <= s.sunset;
}

/**
 * Die „goldene Stunde": das letzte Licht vor dem Untergang. Für einen Reiseplan
 * voller Fotospots die eigentlich interessante Angabe.
 */
export function goldenHourStart(s: SunTimes): number {
  return s.sunset - 60;
}
