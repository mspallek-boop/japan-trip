/**
 * Pausen sind bewusst verplante Zeit. Sie dürfen nur dann Budget kosten, wenn
 * sie auch wirklich stattfinden — sonst verschwinden am Tag stillschweigend
 * Minuten, ohne dass irgendwo eine Pause zu sehen ist.
 */
import { describe, expect, it } from "vitest";
import { dayFeasibility } from "../lib/feasibility";
import { resolveLocations, locationsForDay } from "../lib/trip";
import { buildPlan } from "../lib/plan";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

/** Osaka-Stadttag: genug Ziele, um Pausen sinnvoll zu testen. */
const BLOCK = 2;

function setup(app: UserState) {
  const plan = buildPlan("variant-3", null);
  const all = resolveLocations({ ...app, variantId: "variant-3" }, plan);
  const day = plan.days.find((d) => d.blockId === BLOCK)!;
  return { all, day, plan };
}

describe("Pausen", () => {
  it("kosten Zeit, solange ihr Ziel am Tag steht", () => {
    const { all, day } = setup(base);
    const ohne = dayFeasibility(all, "variant-3", BLOCK, day.overnight, day.date);
    const anchor = ohne.stops[0].location.id;

    const mit = dayFeasibility(
      all, "variant-3", BLOCK, day.overnight, day.date, undefined, undefined,
      [{ afterId: anchor, min: 30 }],
    );

    expect(mit.breakMin).toBe(30);
    expect(mit.availableMin).toBe(ohne.availableMin - 30);
  });

  it("verschiebt alles, was nach ihr kommt", () => {
    const { all, day } = setup(base);
    const ohne = dayFeasibility(all, "variant-3", BLOCK, day.overnight, day.date);
    const anchor = ohne.stops[0].location.id;
    const zweitesZiel = ohne.stops[1].location.id;

    const mit = dayFeasibility(
      all, "variant-3", BLOCK, day.overnight, day.date, undefined, undefined,
      [{ afterId: anchor, min: 30 }],
    );

    const vorher = ohne.stops.find((s) => s.location.id === zweitesZiel)!;
    const nachher = mit.stops.find((s) => s.location.id === zweitesZiel);
    // Das Ziel kann durch das kleinere Budget herausfallen; steht es noch,
    // muss es exakt um die Pause später liegen.
    if (nachher) expect(nachher.arrive).toBe(vorher.arrive + 30);
  });

  it("kosten nichts mehr, wenn ihr Ziel abgehakt ist", () => {
    const { all: allRoh, day } = setup(base);
    const first = dayFeasibility(allRoh, "variant-3", BLOCK, day.overnight, day.date);
    const anchor = first.stops[0].location.id;

    // Derselbe Tag, aber das Ziel der Pause ist erledigt.
    const app: UserState = {
      ...base,
      progress: { [anchor]: { locationId: anchor, state: "done" } },
    };
    const { all } = setup(app);

    const fit = dayFeasibility(
      all, "variant-3", BLOCK, day.overnight, day.date, undefined, undefined,
      [{ afterId: anchor, min: 30 }],
    );

    // Das Ziel steht nicht mehr im Plan, also findet die Pause nicht statt.
    expect(locationsForDay(all, BLOCK).find((l) => l.id === anchor)?.state).toBe("done");
    expect(fit.breakMin).toBe(0);
  });

  it("kosten nichts, wenn ihr Ziel an diesem Tag gar nicht vorkommt", () => {
    const { all, day } = setup(base);
    const fit = dayFeasibility(
      all, "variant-3", BLOCK, day.overnight, day.date, undefined, undefined,
      [{ afterId: "loc-999-gibt-es-nicht", min: 45 }],
    );
    expect(fit.breakMin).toBe(0);
  });
});
