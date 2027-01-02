import type { HomeAssistant } from "./types";

/** An intensive cleaning timed on an X BO (2027-01-01): 4 h 03 min 27 s. The oven tells no time left. */
export const CLEANING_MINUTES = 243;
/** A drying timed on an X BO (2027-01-02): 11 min 59 s. */
export const DRYING_MINUTES = 12;
/** Past this, it is no drying, however hot the drying that ends a cleaning. */
const DRYING_AT_MOST = 15;
/** By then, the water of a cleaning has cooled even a hot oven (48 °C, from 131 °C), and a drying was at 137 °C. */
const TELLING_MINUTES = 5;
const DRYING_ABOVE = 100;
/** Share of the expected time from which a cleaning counts as gone to its end: the manual says it varies. */
const COMPLETE = 0.9;
/** A cleaning started before this is no longer of interest. */
const LOOK_BACK_MS = 12 * 3_600_000;

/** A state and since when, in milliseconds. */
export type Row = readonly [state: string | null, since: number];
export interface Recorded {
  program: Row[];
  status: Row[];
}
export interface Cleaning {
  start: number;
  end?: number;
}

/**
 * The cleaning under way, or the one that ended since the oven was last off. Read from the history, because
 * an entity's own last change is that of the restart when Home Assistant restarted during the cleaning.
 */
export function lastCleaning({ program, status }: Recorded): Cleaning | undefined {
  let run: Cleaning | undefined;
  let gap = false;
  for (const [state, since] of program) {
    if (state === "cleaning") {
      if (!run || run.end !== undefined) run = { start: since };
      gap = false;
    } else if (!state || state === "unavailable" || state === "unknown") {
      gap = true;
    } else {
      // An end that was not seen could have come at any time during the gap.
      if (run && run.end === undefined) run = gap ? undefined : { ...run, end: since };
      else if (state !== "none") run = undefined;
      gap = false;
    }
  }
  const end = run?.end;
  return end !== undefined && status.some(([state, since]) => state === "off" && since >= end) ? undefined : run;
}

/** The oven gives a drying the programme and the name of a cleaning; only the temperature tells them apart. Undefined: too early to say. */
export function isDrying(elapsed: number, temperature: number | undefined): boolean | undefined {
  const minutes = elapsed / 60;
  if (minutes >= DRYING_AT_MOST) return false;
  return minutes < TELLING_MINUTES || temperature === undefined ? undefined : temperature > DRYING_ABOVE;
}

export const isComplete = ({ start, end }: Cleaning, minutes: number): boolean =>
  end !== undefined && minutes > 0 && end - start >= COMPLETE * minutes * 60_000;

/** What the recorder kept of the programme and of the status; nothing when it does not answer. */
export async function recorded(hass: HomeAssistant, program: string, status: string): Promise<Recorded> {
  const rows = (await hass.callWS?.<Record<string, { s: string | null; lu: number; lc?: number }[]>>({
    type: "history/history_during_period",
    start_time: new Date(Date.now() - LOOK_BACK_MS).toISOString(),
    entity_ids: [program, status],
    minimal_response: true,
    no_attributes: true,
    significant_changes_only: false,
  }).catch(() => undefined)) ?? {};
  const read = (id: string): Row[] => (rows[id] ?? []).map(({ s, lu, lc }) => [s, (lc ?? lu) * 1000]);
  return { program: read(program), status: read(status) };
}
