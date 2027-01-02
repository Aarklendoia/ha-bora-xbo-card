import type { Row } from "./cleaning";
import type { HassEntity, HomeAssistant } from "./types";

/** A programme's time, in milliseconds; without an end while it runs. */
export interface Run {
  start: number;
  end?: number;
}
/** The meter at a time, in kWh. */
export type Reading = readonly [kwh: number, at: number];

const WATTS: Record<string, number> = { mW: 0.001, W: 1, kW: 1000 };
const KWH: Record<string, number> = { Wh: 0.001, kWh: 1, MWh: 1000 };

function measure(entity: HassEntity | undefined, units: Record<string, number>): number | undefined {
  const factor = units[entity?.attributes.unit_of_measurement];
  const value = entity?.state.trim() ? Number(entity.state) : NaN;
  return factor !== undefined && Number.isFinite(value) ? value * factor : undefined;
}

/** Watts; a meter clamp at rest wavers around zero, below it too. */
export function wattsOf(entity: HassEntity | undefined): number | undefined {
  const watts = measure(entity, WATTS);
  return watts === undefined ? undefined : Math.max(0, watts);
}

export const kwhOf = (entity: HassEntity | undefined): number | undefined => measure(entity, KWH);

/** The programme under way, else the last one the recorder kept. */
export function lastRun(program: Row[]): Run | undefined {
  let run: Run | undefined;
  let kind: string | undefined;
  for (const [state, since] of program) {
    if (!state || state === "unavailable" || state === "unknown") continue;
    if (state === "none") {
      if (run && run.end === undefined) run = { ...run, end: since };
    } else if (!run || run.end !== undefined || state !== kind) {
      run = { start: since };
      kind = state;
    }
  }
  return run;
}

/** The meter reports about once a minute: what it counted during the last one comes after the end. */
export const isClosed = (readings: Reading[], { end }: Run): boolean => end !== undefined && readings.some(([, at]) => at >= end);

/** What a programme used, in kWh, from the readings since its start, the first one being the meter at that time. */
export function usedBy(run: Run, readings: Reading[]): number | undefined {
  if (!readings.length) return undefined;
  let used = 0;
  for (let i = 1; i < readings.length; i++) {
    const [[before, since], [kwh]] = [readings[i - 1], readings[i]];
    if (run.end !== undefined && since >= run.end) break;
    // A meter that goes down was reset.
    used += kwh < before ? kwh : kwh - before;
  }
  return used;
}

/** The recorder's readings since a time; none when it does not answer. */
export async function readings(hass: HomeAssistant, entity: HassEntity, start: number): Promise<Reading[]> {
  const factor = KWH[entity.attributes.unit_of_measurement];
  const rows = (await hass.callWS?.<Record<string, { s: string; lu: number; lc?: number }[]>>({
    type: "history/history_during_period",
    start_time: new Date(start).toISOString(),
    entity_ids: [entity.entity_id],
    minimal_response: true,
    no_attributes: true,
    significant_changes_only: false,
  }).catch(() => undefined)) ?? {};
  return (rows[entity.entity_id] ?? [])
    .map(({ s, lu, lc }): Reading => [s.trim() ? Number(s) * factor : NaN, (lc ?? lu) * 1000])
    .filter(([kwh]) => Number.isFinite(kwh));
}
