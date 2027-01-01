import { clamp } from "./climate";
import { DEFAULT_RANGES } from "./entity-source";
import { RUNNING, type Action, type Oven, type Phase, type Range, type Source } from "./types";

const STORAGE_KEY = "bora-xbo-card";
/** Smart Open draws the steam out for 10 to 20 s, and the door closes again after 10 s. */
const EXTRACTION_MS = 10_000;
const DOOR_MS = 10_000;
const DONE_MS = 3_600_000;
/** In the demonstration a minute of cooking lasts a second. */
const DEMO_SPEED = 60;
const DEGREES_PER_S = 6;

interface Memory {
  targetTemperature: number;
  targetHumidity: number;
  duration: number;
  targetCore?: number;
  endsAt?: number;
  running: boolean;
}

const START: Memory = { targetTemperature: 150, targetHumidity: 40, duration: 30, running: false };

/**
 * An oven that is not connected: the settings to copy onto it and a countdown, kept by the browser.
 * It knows nothing of the real oven, so it reports no measure, no door and no light.
 */
export class LocalSource implements Source {
  protected memory: Memory = { ...START };

  constructor() {
    this.load();
  }

  protected load(): void {
    try {
      this.memory = { ...START, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") };
    } catch {
      // Storage refused or damaged: the defaults do.
    }
  }

  protected save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.memory));
    } catch {
      // Private window: the settings last as long as the page.
    }
  }

  read(now: number): Oven {
    const m = this.memory;
    const since = m.running && m.endsAt ? now - m.endsAt : undefined;
    // A cooking finished long ago is no news when the dashboard is opened again.
    const running = m.running && !(since !== undefined && since > DONE_MS);
    const remaining = running && since !== undefined ? Math.max(0, -since / 1000) : undefined;
    return {
      phase: remaining === 0 ? "done" : running ? "cooking" : "idle",
      targetTemperature: m.targetTemperature,
      targetHumidity: m.targetHumidity,
      duration: m.duration,
      targetCore: m.targetCore,
      remaining,
    };
  }

  can(action: Action): boolean {
    return action.startsWith("set_") || ["clear_core", "start", "stop"].includes(action);
  }

  range(action: Action): Range {
    return DEFAULT_RANGES[action]!;
  }

  async run(action: Action, value = 0): Promise<void> {
    const m = this.memory;
    if (action.startsWith("set_")) value = clamp(value, this.range(action));
    switch (action) {
      case "set_temperature":
        m.targetTemperature = value;
        break;
      case "set_humidity":
        m.targetHumidity = value;
        break;
      case "set_duration":
        if (m.running && m.endsAt) m.endsAt += (value - m.duration) * 60_000;
        m.duration = value;
        break;
      case "set_core":
        m.targetCore = value;
        m.endsAt = undefined; // the probe ends the cooking, not the clock
        break;
      case "clear_core":
        m.targetCore = undefined;
        if (m.running) m.endsAt = Date.now() + m.duration * 60_000;
        break;
      case "start":
        m.running = true;
        m.endsAt = m.targetCore === undefined ? Date.now() + m.duration * 60_000 : undefined;
        break;
      case "stop":
        m.running = false;
        m.endsAt = undefined;
        break;
    }
    this.save();
  }
}

/** A connected oven, simulated in fast motion, to see what the card does with one. */
export class DemoSource extends LocalSource {
  private _phase: Phase = "idle";
  private _resume: Phase = "idle";
  private _until = 0;
  private _last = Date.now();
  private _temperature = 24;
  private _humidity = 0;
  private _core = 8;
  private _left = 0;
  private _light = true;

  protected load(): void {}
  protected save(): void {}

  read(now: number): Oven {
    this._advance(now);
    const m = this.memory;
    return {
      phase: this._phase,
      temperature: Math.round(this._temperature),
      humidity: Math.round(this._humidity),
      targetTemperature: m.targetTemperature,
      targetHumidity: m.targetHumidity,
      duration: m.duration,
      targetCore: m.targetCore,
      core: Math.round(this._core),
      remaining: RUNNING.includes(this._phase) && m.targetCore === undefined ? this._left : undefined,
      light: this._light,
      cleaningLeft: 35,
      filterDays: 212,
    };
  }

  private _advance(now: number): void {
    const s = Math.min(5, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    const m = this.memory;
    const toward = (from: number, to: number, by: number) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));
    if (this._phase === "extracting") {
      this._humidity = toward(this._humidity, 0, 15 * s);
      if (now >= this._until) {
        this._phase = "door_open";
        this._until = now + DOOR_MS;
      }
      return;
    }
    if (this._phase === "door_open") {
      this._temperature = toward(this._temperature, 24, 1.5 * s);
      if (now >= this._until) this._phase = this._resume;
      return;
    }
    if (!RUNNING.includes(this._phase)) {
      this._temperature = toward(this._temperature, 24, 2 * s);
      this._humidity = toward(this._humidity, 0, 5 * s);
      return;
    }
    this._temperature = toward(this._temperature, m.targetTemperature, DEGREES_PER_S * s);
    this._humidity = toward(this._humidity, m.targetHumidity, 20 * s);
    const gap = m.targetTemperature - this._temperature;
    this._phase = gap > 3 ? "preheating" : gap < -3 ? "cooldown" : "cooking";
    if (this._phase !== "cooking") return;
    if (m.targetCore === undefined) this._left = Math.max(0, this._left - s * DEMO_SPEED);
    else this._core = toward(this._core, m.targetCore, 3 * s);
    if (m.targetCore === undefined ? this._left === 0 : this._core >= m.targetCore) this._phase = "done";
  }

  can(): boolean {
    return true;
  }

  async run(action: Action, value = 0): Promise<void> {
    const before = this.memory.duration;
    await super.run(action, value);
    const now = Date.now();
    switch (action) {
      case "start":
        this._left = this.memory.duration * 60;
        this._core = 8;
        this._phase = "preheating";
        break;
      case "stop":
        this._resume = "idle";
        if (this._phase !== "extracting" && this._phase !== "door_open") this._phase = "idle";
        break;
      case "set_duration":
        this._left = Math.max(60, this._left + (this.memory.duration - before) * 60);
        break;
      case "open_door":
        if (this._phase === "extracting" || this._phase === "door_open") break;
        this._resume = this._phase;
        this._phase = "extracting";
        this._until = now + EXTRACTION_MS;
        break;
      case "open_door_now":
        if (this._phase === "door_open") break;
        if (this._phase !== "extracting") this._resume = this._phase;
        this._phase = "door_open";
        this._until = now + DOOR_MS;
        break;
      case "steam_jet":
        this._humidity = 100;
        break;
      case "light":
        this._light = !this._light;
        break;
    }
  }
}
