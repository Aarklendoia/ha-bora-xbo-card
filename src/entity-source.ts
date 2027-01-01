import { CORE, DURATION, HUMIDITY, TEMPERATURE } from "./climate";
import { PHASES, type Action, type BoraXboCardConfig, type EntityKey, type HomeAssistant, type Oven, type Phase, type Range, type Source } from "./types";

const TARGETS: Partial<Record<Action, EntityKey>> = {
  set_temperature: "target_temperature",
  set_humidity: "target_humidity",
  set_duration: "duration",
  set_core: "target_core_temperature",
  clear_core: "target_core_temperature",
  start: "start",
  stop: "stop",
  open_door: "open_door",
  open_door_now: "open_door_now",
  steam_jet: "steam_jet",
  light: "light",
};
export const DEFAULT_RANGES: Partial<Record<Action, Range>> = {
  set_temperature: TEMPERATURE,
  set_humidity: HUMIDITY,
  set_duration: DURATION,
  set_core: CORE,
};
const SECONDS: Record<string, number> = { s: 1, min: 60, h: 3600 };

/** Reads and drives an oven through whatever entities the configuration names. */
export class EntitySource implements Source {
  constructor(private _hass: HomeAssistant, private _config: BoraXboCardConfig) {}

  private _entity(key: EntityKey | undefined) {
    const id = key && this._config.entities?.[key];
    const entity = id ? this._hass.states[id] : undefined;
    return entity && entity.state !== "unavailable" ? entity : undefined;
  }

  private _number(key: EntityKey): number | undefined {
    const state = this._entity(key)?.state;
    const value = state === undefined || state.trim() === "" ? NaN : Number(state);
    return Number.isFinite(value) ? value : undefined;
  }

  private _text(key: EntityKey): string | undefined {
    const state = this._entity(key)?.state;
    return state && state !== "unknown" ? state : undefined;
  }

  /** A timer, a timestamp or a duration. */
  private _remaining(now: number): number | undefined {
    const entity = this._entity("remaining");
    if (!entity) return undefined;
    if (entity.entity_id.startsWith("timer.")) {
      if (entity.state !== "active") return undefined;
      const end = Date.parse(entity.attributes.finishes_at);
      return Number.isFinite(end) ? Math.max(0, (end - now) / 1000) : undefined;
    }
    const value = this._number("remaining");
    if (value !== undefined) return value * (SECONDS[entity.attributes.unit_of_measurement] ?? 60);
    const end = Date.parse(entity.state);
    return Number.isFinite(end) ? Math.max(0, (end - now) / 1000) : undefined;
  }

  private _phase(remaining: number | undefined): Phase {
    const named = Object.keys(this._config.entities ?? {}) as EntityKey[];
    if (this._config.entities?.phase) {
      const state = this._text("phase");
      if (!state) return "unavailable";
      const phase = this._config.phases?.[state] ?? state;
      return PHASES.includes(phase as Phase) ? (phase as Phase) : "idle";
    }
    if (!named.some((key) => this._entity(key))) return "unavailable";
    if (["on", "open"].includes(this._text("door") ?? "")) return "door_open";
    return remaining ? "cooking" : "idle";
  }

  read(now: number): Oven {
    const remaining = this._remaining(now);
    const core = this._number("target_core_temperature");
    const light = this._text("light");
    return {
      phase: this._phase(remaining),
      program: this._text("program"),
      temperature: this._number("temperature"),
      targetTemperature: this._number("target_temperature"),
      humidity: this._number("humidity"),
      targetHumidity: this._number("target_humidity"),
      duration: this._number("duration"),
      remaining,
      core: this._number("core_temperature"),
      targetCore: core && core > 0 ? core : undefined, // 0 stands for "no core temperature"
      light: light === undefined ? undefined : light === "on",
      cleaningLeft: this._number("cleaning_left"),
      filterDays: this._number("filter_days"),
    };
  }

  can(action: Action): boolean {
    const entity = this._entity(TARGETS[action]);
    if (!entity) return false;
    if (action.startsWith("set_")) return /^(input_)?number\./.test(entity.entity_id);
    if (action === "clear_core") return /^(input_)?number\./.test(entity.entity_id) && Number(entity.attributes.min) <= 0;
    return true;
  }

  range(action: Action): Range {
    const fallback = DEFAULT_RANGES[action] ?? CORE;
    const attributes = this._entity(TARGETS[action])?.attributes ?? {};
    const min = Number(attributes.min ?? fallback.min);
    return {
      // 0 switches the core temperature off, it is not one to aim for.
      min: action === "set_core" && min <= 0 ? fallback.min : min,
      max: Number(attributes.max ?? fallback.max),
      step: Number(attributes.step ?? fallback.step),
    };
  }

  run(action: Action, value?: number): Promise<unknown> {
    const entity_id = this._entity(TARGETS[action])?.entity_id;
    if (!entity_id) return Promise.reject(new Error(`No entity for ${action}`));
    const domain = entity_id.split(".")[0];
    const call = (service: string, data = {}) => this._hass.callService(domain, service, { entity_id, ...data });
    if (action === "clear_core") return call("set_value", { value: 0 });
    if (action.startsWith("set_")) return call("set_value", { value });
    switch (domain) {
      case "button":
      case "input_button":
        return call("press");
      case "cover":
        return call("open_cover");
      case "light":
      case "switch":
      case "input_boolean":
        return call(action === "light" ? "toggle" : "turn_on");
      default: // script, scene
        return call("turn_on");
    }
  }
}
