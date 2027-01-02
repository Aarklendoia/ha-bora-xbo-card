export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed: string;
  last_updated: string;
}

/** Entry of the entity registry, as the frontend exposes it in hass.entities. */
export interface EntityRegistryEntry {
  entity_id: string;
  device_id?: string;
  platform?: string;
  translation_key?: string;
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  entities?: Record<string, EntityRegistryEntry>;
  language?: string;
  locale?: { language: string };
  callWS?<T>(message: Record<string, unknown>): Promise<T>;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
}

export const PHASES = [
  "off", "idle", "waiting", "preheating", "cooldown", "cooking", "extracting",
  "door_open", "done", "cleaning", "drying", "paused", "shutdown", "error", "released", "unavailable",
] as const;
export type Phase = (typeof PHASES)[number];
/** Phases in which a cooking is under way. */
export const RUNNING: Phase[] = ["preheating", "cooldown", "cooking"];

/** What a cooking is made of, as the videos are named. */
export type Climate = "hot_air" | "steam" | "grill";

export const ENTITY_KEYS = [
  "phase", "program", "temperature", "target_temperature", "humidity", "target_humidity",
  "duration", "remaining", "core_temperature", "target_core_temperature", "door", "light",
  "start", "stop", "open_door", "open_door_now", "steam_jet", "cleaning_left", "filter_days",
] as const;
export type EntityKey = (typeof ENTITY_KEYS)[number];

export interface BoraXboCardConfig {
  type: string;
  name?: string;
  /** Simulates a connected oven, in fast motion. */
  demo?: boolean;
  /** Keeps to the settings and the countdown, even with an oven in Home Assistant. */
  local?: boolean;
  /** Oven of the BORA One integration; the first one found when left out. */
  device?: string;
  entities?: Partial<Record<EntityKey, string>>;
  /** Maps the states of the phase entity to the card's phases. */
  phases?: Record<string, Phase>;
  /** The user's own videos, by climate or by phase, in place of the drawing. */
  videos?: Partial<Record<Phase | Climate, string>>;
  /** Minutes an intensive cleaning is expected to take; 0 for no estimate. */
  cleaning_duration?: number;
  /** Sensor of the oven's power, from a meter of the user's own. */
  power?: string;
  /** Sensor of the energy it has used: a meter that only goes up. */
  energy?: string;
  show_presets?: boolean;
  show_converter?: boolean;
}

export type Action =
  | "set_temperature" | "set_humidity" | "set_duration" | "set_core" | "clear_core"
  | "start" | "stop" | "open_door" | "open_door_now" | "steam_jet" | "light";

export interface Range {
  min: number;
  max: number;
  step: number;
}

/** The oven as the card draws it. What is not known is undefined, never guessed. */
export interface Oven {
  phase: Phase;
  program?: string;
  /** Kind of programme, as the BORA One integration names it. */
  programKind?: string;
  /** Cooking step, in the oven's words. */
  step?: string;
  /** Seconds. */
  stepRemaining?: number;
  /** Seconds. */
  eggTimer?: number;
  /** Percentage, when the oven reports it. */
  progress?: number;
  childLock?: boolean;
  error?: string;
  temperature?: number;
  targetTemperature?: number;
  humidity?: number;
  targetHumidity?: number;
  /** Minutes. */
  duration?: number;
  /** Seconds. */
  remaining?: number;
  /** Seconds since the programme was seen starting, for an oven that does not tell the time left. */
  elapsed?: number;
  /** When the cleaning (if intensive) or the drying under way should end, in milliseconds: an estimate, the oven does not tell. */
  estimatedEnd?: number;
  /** Too early to tell this cleaning from a drying. */
  maybeDrying?: boolean;
  /** The oven is at rest after a cleaning that went to its end. */
  cleaned?: boolean;
  core?: number;
  targetCore?: number;
  light?: boolean;
  /** Percentage left before the next intensive cleaning. */
  cleaningLeft?: number;
  filterDays?: number;
}

/** Where the oven comes from: an integration, chosen entities, the card's own memory, or the demonstration. */
export interface Source {
  read(now: number): Oven;
  can(action: Action): boolean;
  range(action: Action): Range;
  run(action: Action, value?: number): Promise<unknown>;
}
