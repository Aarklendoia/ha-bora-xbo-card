import { CLEANING_MINUTES, DRYING_MINUTES, isComplete, isDrying, lastCleaning, type Cleaning, type Recorded } from "./cleaning";
import { CORE } from "./climate";
import type { Action, HassEntity, HomeAssistant, Oven, Phase, Range, Source } from "./types";

export const PLATFORM = "bora_one";

/** Translation keys of the integration's oven entities; they hold when an entity is renamed. */
const KEYS = [
  "status", "error", "oven_program", "oven_program_name", "oven_cooking_step", "oven_temperature",
  "oven_target_temperature", "oven_humidity", "oven_target_humidity", "core_temperature",
  "target_core_temperature", "step_end", "program_end", "egg_timer_end", "program_progress",
  "programme_result", "child_lock", "door", "bluetooth_connection", "stop_program",
] as const;
type Key = (typeof KEYS)[number];
export type BoraOneEntities = Partial<Record<Key, string>>;

/** The oven of the BORA One integration (the device asked for, else the first); it also has cooktops. */
export function findOven(hass: HomeAssistant, device?: string): BoraOneEntities | undefined {
  const entries = Object.values(hass.entities ?? {}).filter((entry) => entry.platform === PLATFORM);
  const oven = device ?? entries.find((entry) => entry.translation_key === "oven_program")?.device_id;
  if (!oven) return undefined;
  const found: BoraOneEntities = {};
  for (const entry of entries)
    if (entry.device_id === oven && KEYS.includes(entry.translation_key as Key))
      found[entry.translation_key as Key] = entry.entity_id;
  return found;
}

/** Reads the X BO through the BORA One integration, which can stop a programme and nothing else. */
export class BoraOneSource implements Source {
  constructor(
    private _hass: HomeAssistant, private _ids: BoraOneEntities,
    private _recorded: Recorded = { program: [], status: [] }, private _cleaningMinutes = CLEANING_MINUTES,
  ) {}

  private _entity(key: Key): HassEntity | undefined {
    const entity = this._hass.states[this._ids[key] ?? ""];
    // "—" is what the integration's text sensors say when they do not apply.
    return entity && !["unavailable", "unknown", "—", ""].includes(entity.state) ? entity : undefined;
  }

  private _text = (key: Key): string | undefined => this._entity(key)?.state;

  private _number(key: Key): number | undefined {
    const entity = this._entity(key);
    const value = entity ? Number(entity.state) : NaN;
    if (!Number.isFinite(value)) return undefined;
    // Home Assistant may have converted the temperature for the user; the oven counts in Celsius.
    return entity!.attributes.unit_of_measurement === "°F" ? Math.round(((value - 32) * 5) / 9) : value;
  }

  private _left(key: Key, now: number): number | undefined {
    const end = Date.parse(this._text(key) ?? "");
    return Number.isFinite(end) ? Math.max(0, (end - now) / 1000) : undefined;
  }

  /** The oven tells neither preheating nor cooldown apart from cooking, so neither does the card. */
  private _phase(): Phase {
    if (this._text("bluetooth_connection") === "off") return "released";
    const status = this._text("status");
    if (status === "error") return "error";
    if (status === "off") return "off";
    if (status && this._text("door") === "on") return "door_open";
    switch (status) {
      case "paused":
        return "paused";
      case "cooking":
        return this._text("oven_program") === "cleaning" ? "cleaning" : "cooking";
      case "standby":
        if (/^shutdown/i.test(this._text("oven_program_name") ?? "")) return "shutdown";
        return this._text("programme_result") === "finished" ? "done" : "idle";
      default:
        return "unavailable";
    }
  }

  private _cleaning(): Cleaning | undefined {
    // The recorder lags by a few seconds: the present states come last.
    const upToNow = (rows: Recorded["program"], key: Key): Recorded["program"] => {
      const entity = this._hass.states[this._ids[key] ?? ""];
      const since = Date.parse(entity?.last_changed ?? "");
      return entity && Number.isFinite(since) ? [...rows, [entity.state, since]] : rows;
    };
    return lastCleaning({
      program: upToNow(this._recorded.program, "oven_program"),
      status: upToNow(this._recorded.status, "status"),
    });
  }

  /** Counted by Home Assistant, so it starts again when the link to the oven is lost. */
  private _elapsed(now: number): number | undefined {
    const since = Date.parse(this._entity("oven_program")?.last_changed ?? "");
    return Number.isFinite(since) ? Math.max(0, (now - since) / 1000) : undefined;
  }

  read(now: number): Oven {
    const phase = this._phase();
    if (["released", "off", "unavailable"].includes(phase)) return { phase };
    const active = ["cooking", "paused", "cleaning", "door_open"].includes(phase);
    const error = this._text("error");
    const program = this._left("program_end", now);
    const step = this._left("step_end", now);
    const oven: Oven = {
      phase,
      temperature: this._number("oven_temperature"),
      humidity: this._number("oven_humidity"),
      childLock: this._text("child_lock") === "on",
      eggTimer: this._left("egg_timer_end", now),
      error: error === "none" ? undefined : error,
    };
    // The countdown of the shutdown stays at 0 for its last minutes.
    if (phase === "shutdown") return { ...oven, remaining: step || undefined };
    if (phase === "idle") {
      const cleaning = this._cleaning();
      return cleaning && isComplete(cleaning, this._cleaningMinutes) ? { ...oven, phase: "done", cleaned: true } : oven;
    }
    if (!active) return oven;
    if (phase === "cleaning") {
      const start = this._cleaning()?.start;
      if (start !== undefined) {
        oven.elapsed = Math.max(0, (now - start) / 1000);
        const drying = isDrying(oven.elapsed, oven.temperature);
        if (drying) oven.phase = "drying";
        oven.maybeDrying = drying === undefined;
        const end = start + (drying ? DRYING_MINUTES : this._cleaningMinutes) * 60_000;
        // Past its time, the estimate was wrong: the time running says more.
        oven.estimatedEnd = end > now && !oven.maybeDrying && this._cleaningMinutes > 0 ? end : undefined;
      }
    }
    const targetCore = this._number("target_core_temperature");
    return {
      ...oven,
      program: this._text("oven_program_name"),
      programKind: this._text("oven_program"),
      step: this._text("oven_cooking_step"),
      targetTemperature: this._number("oven_target_temperature"),
      // Unknown for 0 % and below as well: it cannot be told from a mode without humidity.
      targetHumidity: this._number("oven_target_humidity"),
      // Manual cooking is a single step and has no programme end.
      remaining: program ?? step,
      elapsed: (program ?? step) === undefined ? oven.elapsed ?? this._elapsed(now) : undefined,
      stepRemaining: program !== undefined ? step : undefined,
      // Stays at 0 in manual cooking.
      progress: this._number("program_progress") || undefined,
      // The probe may live in the oven: without a target, it only measures the air.
      core: targetCore === undefined ? undefined : this._number("core_temperature"),
      targetCore,
    };
  }

  can(action: Action): boolean {
    const button = this._hass.states[this._ids.stop_program ?? ""];
    // A button never pressed is "unknown"; out of reach, it is "unavailable".
    return action === "stop" && !!button && button.state !== "unavailable";
  }

  range(): Range {
    return CORE; // nothing can be set
  }

  run(action: Action): Promise<unknown> {
    if (!this.can(action)) return Promise.reject(new Error(`BORA One cannot ${action}`));
    return this._hass.callService("button", "press", { entity_id: this._ids.stop_program });
  }
}
