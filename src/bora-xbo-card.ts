import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { mdiLightbulbOnOutline, mdiLightbulbOutline, mdiMinus, mdiPlus } from "@mdi/js";
import { MODES, PRESETS, clamp, climateOf, fromConventional, modeOf, type Mode, type Preset } from "./climate";
import { BoraOneSource, findOven, type BoraOneEntities } from "./bora-one-source";
import { CLEANING_MINUTES, recorded, type Recorded } from "./cleaning";
import { isClosed, kwhOf, lastRun, readings, usedBy, wattsOf, type Reading, type Run } from "./energy";
import { cavity } from "./cavity";
import { videoOf } from "./scene";
import { EntitySource } from "./entity-source";
import { DemoSource, LocalSource } from "./local-source";
import { localizer, type LocalizeKey, type Localizer } from "./localize";
import { styles } from "./styles";
import { RUNNING, type Action, type BoraXboCardConfig, type HomeAssistant, type Oven, type Source } from "./types";
import "./editor";

const VERSION = "0.3.1"; // x-release-please-version
/** How long a value just sent stays shown while the oven has not reported it. */
const PENDING_MS = 4_000;

console.info(`%c BORA-XBO-CARD %c ${VERSION} `, "color:#fff;background:#101214;font-weight:700", "color:inherit");

const ACTIONS: Action[] = ["start", "stop", "open_door", "steam_jet"];

type Setting = "set_temperature" | "set_humidity" | "set_duration" | "set_core";

@customElement("bora-xbo-card")
export class BoraXboCard extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private _config?: BoraXboCardConfig;
  @state() private _now = Date.now();
  /** Values being dragged, or sent and not reported yet. */
  @state() private _drafts: Partial<Record<Setting, { value: number; until: number }>> = {};
  @state() private _failed = false;
  @state() private _conventional = 180;
  @state() private _askStop = false;
  /** Videos that did not load: the drawing takes their place. */
  @state() private _broken: string[] = [];
  /** What the recorder kept of the oven, to time a cleaning. */
  @state() private _recorded?: Recorded;
  private _recordedFor = "";
  /** The energy meter since the start of a programme. */
  @state() private _readings?: { start: number; rows: Reading[] };
  private _readingsFor = "";
  private _own: LocalSource = new LocalSource();
  private _boraOne?: BoraOneEntities;
  private _timer?: number;

  static styles = styles;

  static getConfigElement() {
    return document.createElement("bora-xbo-card-editor");
  }

  static getStubConfig(): Partial<BoraXboCardConfig> {
    return {};
  }

  setConfig(config: BoraXboCardConfig): void {
    if (!config) throw new Error("Invalid configuration");
    if (config.entities && typeof config.entities !== "object") throw new Error("entities must be a mapping");
    if (config.videos && (typeof config.videos !== "object" || Array.isArray(config.videos))) throw new Error("videos must be a mapping");
    const minutes = config.cleaning_duration;
    if (minutes !== undefined && !(typeof minutes === "number" && minutes >= 0)) throw new Error("cleaning_duration must be a number of minutes");
    this._broken = [];
    if (Boolean(config.demo) !== this._own instanceof DemoSource)
      this._own = config.demo ? new DemoSource() : new LocalSource();
    this._config = config;
  }

  getCardSize(): number {
    return 10;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._timer = window.setInterval(() => (this._now = Date.now()), 1000);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if ([...changed.keys()].some((key) => key !== "hass")) return true;
    const old = changed.get("hass") as HomeAssistant | undefined;
    if (!old || !this.hass || old.language !== this.hass.language) return true;
    if (old.entities !== this.hass.entities) return true;
    return [this._config?.power ?? "", this._config?.energy ?? "", ...Object.values(this._config?.entities ?? {}), ...Object.values(this._boraOne ?? {})].some(
      (id) => old.states[id] !== this.hass!.states[id],
    );
  }

  protected willUpdate(changed: PropertyValues): void {
    const old = changed.get("hass") as HomeAssistant | undefined;
    if (this.hass && (changed.has("_config") || !old || old.entities !== this.hass.entities))
      this._boraOne = findOven(this.hass, this._config?.device);
    this._recall();
    this._readMeter();
    // A question about a cooking that has ended must not wait for the next one.
    if (this._askStop && this.hass && this._config && ["idle", "done", "off", "shutdown", "released", "unavailable"].includes(this._source.read(Date.now()).phase))
      this._askStop = false;
  }

  /** Asks the recorder again each time the oven changes programme or state. */
  private _recall(): void {
    const states = this.hass?.states;
    const program = states?.[this._boraOne?.oven_program ?? ""];
    const status = states?.[this._boraOne?.status ?? ""];
    if (!program || !status || !this._config || this._kind !== "bora_one") return;
    const asked = [program, status].map((entity) => `${entity.entity_id} ${entity.last_changed}`).join();
    if (asked === this._recordedFor) return;
    this._recordedFor = asked;
    this._recorded = undefined;
    void recorded(this.hass!, program.entity_id, status.entity_id).then((rows) => {
      if (asked === this._recordedFor) this._recorded = rows;
    });
  }

  private get _lastRun(): Run | undefined {
    const program = this.hass?.states[this._boraOne?.oven_program ?? ""];
    if (!program || !this._recorded || !this._config || this._kind !== "bora_one") return undefined;
    // The recorder lags by a few seconds: the present state comes last.
    return lastRun([...this._recorded.program, [program.state, Date.parse(program.last_changed)]]);
  }

  /** Asks for the meter's readings at each programme's start and end, and until its last minute is counted. */
  private _readMeter(): void {
    const meter = this.hass?.states[this._config?.energy ?? ""];
    const run = meter && this._lastRun;
    if (!run || kwhOf(meter) === undefined) return;
    const known = this._readings?.start === run.start ? this._readings.rows : [];
    const open = run.end !== undefined && !isClosed(known, run);
    const asked = [meter.entity_id, run.start, run.end, open ? meter.last_changed : ""].join();
    if (asked === this._readingsFor || (run.end !== undefined && !open)) return;
    this._readingsFor = asked;
    void readings(this.hass!, meter, run.start).then((rows) => {
      if (asked === this._readingsFor) this._readings = { start: run.start, rows };
    });
  }

  private get _cleaningMinutes(): number {
    return this._config?.cleaning_duration ?? CLEANING_MINUTES;
  }

  protected updated(): void {
    const video = this.renderRoot.querySelector("video");
    if (!video) return;
    // A browser pauses a video that was moved on the page: it is set going again here.
    if (this._oven(this._source).phase === "paused") video.pause();
    else if (video.paused) video.play().catch(() => undefined);
  }

  private _renderOven(oven: Oven): TemplateResult {
    const src = videoOf(oven, this._config!.videos);
    if (!src || this._broken.includes(src) || matchMedia("(prefers-reduced-motion: reduce)").matches) return cavity(oven);
    return html`<video class="film" src=${src} .muted=${true} loop playsinline aria-hidden="true"
      @error=${() => (this._broken = [...this._broken, src])}></video>`;
  }

  private get _kind(): "demo" | "local" | "entities" | "bora_one" {
    const config = this._config!;
    if (config.demo) return "demo";
    if (config.local) return "local";
    if (Object.values(config.entities ?? {}).some(Boolean)) return "entities";
    return this._boraOne ? "bora_one" : "local";
  }

  private get _t(): Localizer {
    return localizer(this.hass?.locale?.language ?? this.hass?.language);
  }

  private get _source(): Source {
    switch (this._kind) {
      case "entities":
        return new EntitySource(this.hass!, this._config!);
      case "bora_one":
        return new BoraOneSource(this.hass!, this._boraOne!, this._recorded, this._cleaningMinutes);
      default:
        return this._own;
    }
  }

  private async _run(action: Action, value?: number): Promise<void> {
    this._failed = false;
    this._askStop = false;
    try {
      await this._source.run(action, value);
    } catch {
      this._failed = true;
      this._drafts = {};
    }
    this._now = Date.now();
    this.requestUpdate(); // the clock may not have moved since the last drawing
  }

  private _set(action: Setting, value: number, send = true): void {
    // While dragging, the value stays until it is let go.
    this._drafts = { ...this._drafts, [action]: { value, until: send ? Date.now() + PENDING_MS : Infinity } };
    if (send) void this._run(action, value);
  }

  private _climate(climate: { temperature: number; humidity: number }): void {
    const source = this._source;
    if (source.can("set_temperature"))
      this._set("set_temperature", clamp(climate.temperature, source.range("set_temperature")));
    if (source.can("set_humidity")) this._set("set_humidity", clamp(climate.humidity, source.range("set_humidity")));
  }

  private _preset(preset: Preset): void {
    const source = this._source;
    this._climate(preset);
    if (preset.duration && source.can("set_duration")) this._set("set_duration", preset.duration);
    if (preset.core && source.can("set_core")) this._set("set_core", preset.core);
    else if (!preset.core && source.can("clear_core")) this._clearCore();
  }

  private _clearCore(): void {
    const { set_core: _, ...drafts } = this._drafts;
    this._drafts = drafts;
    void this._run("clear_core");
  }

  /** The oven, with the values the user has just set in place of the ones not reported yet. */
  private _oven(source: Source): Oven {
    const oven = source.read(this._now);
    const draft = (action: Setting, reported: number | undefined) => {
      const pending = this._drafts[action];
      return pending && pending.until > Date.now() ? pending.value : reported;
    };
    return {
      ...oven,
      targetTemperature: draft("set_temperature", oven.targetTemperature),
      targetHumidity: draft("set_humidity", oven.targetHumidity),
      duration: draft("set_duration", oven.duration),
      targetCore: draft("set_core", oven.targetCore),
    };
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._config || !this.hass) return nothing;
    const t = this._t;
    const source = this._source;
    const oven = this._oven(source);
    return html`<ha-card>
      <div class="top">
        <div class="name">${this._config.name || "BORA X BO"}</div>
        ${source.can("light")
          ? html`<button class="icon" aria-label=${t("light")} title=${t("light")}
              aria-pressed=${oven.light ? "true" : "false"} @click=${() => this._run("light")}>
              ${icon(oven.light ? mdiLightbulbOnOutline : mdiLightbulbOutline)}
            </button>`
          : nothing}
      </div>
      ${this._renderFront(oven)} ${this._renderActions(oven, source)}
      ${this._failed ? html`<div class="error" role="alert">${t("failed")}</div>` : nothing}
      ${this._renderClimate(oven, source)} ${this._renderEnding(oven, source)}
      ${this._config.show_presets !== false && source.can("set_temperature") ? this._renderPresets() : nothing}
      ${this._config.show_converter !== false ? this._renderConverter(source.can("set_temperature")) : nothing}
      ${this._renderConsumption()} ${this._renderCare(oven)}
    </ha-card>`;
  }

  private _hint(oven: Oven): string | undefined {
    const t = this._t;
    const local = this._kind === "local";
    if (oven.phase === "error" && oven.error) return t("error_hint", { code: oven.error });
    if (local && oven.phase === "cooking" && oven.targetCore !== undefined) return t("core_local", { core: oven.targetCore });
    if (oven.cleaned) return t("cleaned_hint");
    if (oven.maybeDrying) return t("maybe_drying_hint");
    if (oven.estimatedEnd !== undefined) return t(oven.phase === "drying" ? "drying_estimate_hint" : "estimate_hint");
    if (["waiting", "cooldown", "extracting", "door_open", "shutdown", "released"].includes(oven.phase)) return t(`${oven.phase}_hint` as LocalizeKey);
    return local ? t("local") : undefined;
  }

  /** The programme's own name, or its kind for the generic names the oven gives in English. */
  private _program({ phase, program, programKind }: Oven): string | undefined {
    const t = this._t;
    if (["cleaning", "drying"].includes(phase) && program && /^maintenance program$/i.test(program)) return undefined;
    if (program && /^classic program$/i.test(program)) return t("classic");
    if (program && !/^(automatic|manual|special) program$/i.test(program)) return program;
    const kinds = ["manual_cooking", "automatic_cooking", "special_program"];
    return programKind && kinds.includes(programKind) ? t(programKind as LocalizeKey) : program;
  }

  private _time(at: number): string {
    const language = this.hass?.locale?.language ?? this.hass?.language;
    return new Date(at).toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });
  }

  /** What the three figures do not say; only an oven that reports it has any. */
  private _details(oven: Oven): string[] {
    const t = this._t;
    const details: string[] = [];
    if (oven.step)
      details.push(oven.stepRemaining ? `${t("step")} ${oven.step}, ${clock(oven.stepRemaining)}` : `${t("step")} ${oven.step}`);
    if (oven.targetCore !== undefined && oven.remaining !== undefined) details.push(`${t("remaining")} ${clock(oven.remaining)}`);
    if (oven.estimatedEnd !== undefined) details.push(`${t("elapsed")} ${clock(oven.elapsed)}`);
    if (oven.targetCore === undefined && oven.core !== undefined && this._kind !== "demo")
      details.push(`${t("probe")} ${oven.core} °C`);
    if (oven.eggTimer) details.push(`${t("egg_timer")} ${clock(oven.eggTimer)}`);
    if (oven.childLock) details.push(t("child_lock"));
    return details;
  }

  private _renderFront(oven: Oven): TemplateResult {
    const t = this._t;
    const demo = this._kind === "demo";
    const details = this._details(oven);
    const humidity = oven.targetHumidity;
    const measured = (value: number | undefined, unit: string, sign = false) =>
      value === undefined ? "" : `${t("now")} ${sign ? signed(value) : value} ${unit}`;
    const byCore = oven.targetCore !== undefined;
    const since = oven.remaining === undefined && oven.duration === undefined ? oven.elapsed : undefined;
    const hint = this._hint(oven);
    // An oven that is off has no figures: no row of dashes.
    const known = [oven.temperature, oven.targetTemperature, humidity, oven.humidity, oven.duration, oven.remaining, oven.elapsed, oven.targetCore]
      .some((value) => value !== undefined);
    const total = (oven.duration ?? 0) * 60;
    const estimate = oven.estimatedEnd;
    const progress = estimate !== undefined ? (oven.elapsed ?? 0) / ((oven.elapsed ?? 0) + (estimate - this._now) / 1000)
      : oven.progress !== undefined ? oven.progress / 100 : byCore
      ? oven.core !== undefined ? oven.core / oven.targetCore! : undefined
      : oven.remaining !== undefined && total ? 1 - oven.remaining / total : undefined;
    return html`<div class="front">
      <div class="screen">
        <div class="phase" aria-live="polite">
          <strong>${t(oven.cleaned ? "cleaned" : oven.maybeDrying ? "maybe_drying" : oven.phase)}</strong>${demo ? html`<span>${t("demo")}</span>` : this._program(oven) ? html`<span>${this._program(oven)}</span>` : nothing}
        </div>
        ${known ? html`<div class="values">
          <div class="value">
            <span class="label">${t("temperature")}</span>
            <b>${oven.targetTemperature ?? oven.temperature ?? "–"} °C</b>
            <small>${oven.targetTemperature !== undefined ? measured(oven.temperature, "°C") : oven.temperature !== undefined ? t("now") : nothing}</small>
          </div>
          <div class="value ${humidity ? (humidity > 0 ? "add" : "dry") : ""}">
            <span class="label">${t("humidity")}</span>
            <b>${humidity === undefined ? (oven.humidity ?? "–") : signed(humidity)} %</b>
            <small>${humidity !== undefined ? measured(oven.humidity, "%", true) : oven.humidity !== undefined ? t("now") : nothing}</small>
          </div>
          <div class="value">
            <span class="label">${t(byCore ? "core_short" : estimate !== undefined ? (oven.phase === "drying" ? "estimated_end" : "intensive_end") : since !== undefined ? "elapsed" : oven.remaining !== undefined ? "remaining" : "duration")}</span>
            <b>${byCore ? `${oven.targetCore} °C` : estimate !== undefined ? this._time(estimate) : clock(since ?? oven.remaining ?? (oven.duration === undefined ? undefined : total))}</b>
            <small>${byCore ? measured(oven.core, "°C") : nothing}</small>
          </div>
        </div>` : nothing}
        ${details.length ? html`<div class="details">${details.map((text) => html`<span>${text}</span>`)}</div>` : nothing}
        ${hint ? html`<div class="hint">${hint}</div>` : nothing}
      </div>
      <div class="progress">
        ${progress !== undefined && (RUNNING.includes(oven.phase) || estimate !== undefined)
          ? html`<div style="width:${clamp(progress * 100, { min: 0, max: 100 })}%"></div>`
          : nothing}
      </div>
      ${this._renderOven(oven)}
    </div>`;
  }

  private _renderActions(oven: Oven, source: Source): TemplateResult | typeof nothing {
    const t = this._t;
    const running = RUNNING.includes(oven.phase);
    // A cooking goes on behind an open door: it must still be possible to stop it.
    const stoppable = running || ["waiting", "extracting", "door_open", "paused"].includes(oven.phase) ||
      // Only there to be stopped: a cleaning or a drying is the oven's own business otherwise.
      (this._kind === "bora_one" && ["cleaning", "drying"].includes(oven.phase));
    const local = this._kind === "local";
    const offline = oven.phase === "unavailable";
    const button = (action: Action, label: LocalizeKey, primary = false, disabled = false) =>
      source.can(action)
        ? html`<button class=${primary ? "primary" : ""} ?disabled=${disabled || offline} @click=${() => this._run(action)}>
            ${t(label)}
          </button>`
        : nothing;
    const busy = ["cleaning", "drying"].includes(oven.phase);
    // What cannot be started again from here is not stopped by a slip of the finger.
    const final = stoppable && source.can("stop") && !source.can("start");
    if (final && this._askStop)
      return html`<div class="confirm" role="alertdialog" aria-label=${t("stop_confirm")}>
        ${t("stop_confirm")}
        <div class="actions">
          ${button("stop", "stop_program", true)}
          <button @click=${() => (this._askStop = false)}>${t("keep_cooking")}</button>
        </div>
      </div>`;
    if (!ACTIONS.some((action) => source.can(action))) return nothing;
    if (final && !source.can("open_door") && !source.can("steam_jet"))
      return html`<div class="actions"><button @click=${() => (this._askStop = true)}>${t("stop_program")}…</button></div>`;
    if (this._kind === "bora_one") return nothing;
    return html`<div class="actions">
      ${stoppable
        ? final
          ? html`<button class="primary" @click=${() => (this._askStop = true)}>${t("stop")}</button>`
          : button("stop", "stop", true)
        : button("start", local && oven.targetCore === undefined ? "start_local" : "start", true, busy)}
      ${oven.phase === "extracting"
        ? button("open_door_now", "open_now")
        : button("open_door", "open_door", false, oven.phase === "door_open" || oven.phase === "cleaning")}
      ${button("steam_jet", "steam_jet", false, !running)}
    </div>`;
  }

  private _renderClimate(oven: Oven, source: Source): TemplateResult | typeof nothing {
    const t = this._t;
    const { targetTemperature: temperature, targetHumidity: humidity } = oven;
    const mode = temperature !== undefined && humidity !== undefined ? modeOf(temperature, humidity) : undefined;
    const settable = source.can("set_temperature") && source.can("set_humidity");
    return html`
      ${mode && settable
        ? html`<div class="block">
            <div class="modes">
              ${MODES.map((item: Mode) => html`<button aria-pressed=${item === mode ? "true" : "false"}
                @click=${() => item !== mode && this._climate(climateOf(item, temperature!))}>${t(item)}</button>`)}
            </div>
            <div class="hint">${t(`${mode}_hint` as LocalizeKey)}</div>
          </div>`
        : nothing}
      ${temperature !== undefined && source.can("set_temperature")
        ? this._renderSlider(source, "set_temperature", t("temperature"), temperature, `${temperature} °C`)
        : nothing}
      ${humidity !== undefined && source.can("set_humidity")
        ? html`<div class="setting">
            ${this._renderSlider(source, "set_humidity", t("humidity"), humidity,
              `${signed(humidity)} % · ${t(humidity < 0 ? "dry_out" : humidity > 0 ? "add_steam" : "neutral")}`)}
            <div class="scale"><span class="hint">−100</span><span class="hint">0</span><span class="hint">+100</span></div>
          </div>`
        : nothing}
    `;
  }

  private _renderEnding(oven: Oven, source: Source): TemplateResult {
    const t = this._t;
    const core = oven.targetCore;
    return html`
      ${oven.duration !== undefined && core === undefined && source.can("set_duration")
        ? this._renderSlider(source, "set_duration", t("duration"), oven.duration, clock(oven.duration * 60), 180)
        : nothing}
      ${core !== undefined && source.can("set_core")
        ? html`<div class="block">
            ${this._renderSlider(source, "set_core", t("core"), core, `${core} °C`)}
            <div class="hint">${t("core_hint")}</div>
          </div>`
        : nothing}
      ${core === undefined && source.can("set_core")
        ? html`<div class="actions"><button @click=${() => this._set("set_core", 60)}>${t("core_on")}</button></div>`
        : core !== undefined && source.can("clear_core")
          ? html`<div class="actions"><button @click=${this._clearCore}>${t("core_off")}</button></div>`
          : nothing}
    `;
  }

  private _renderSlider(
    source: Source, action: Setting, label: string, value: number, text: string, sliderMax?: number,
  ): TemplateResult {
    const t = this._t;
    const range = source.range(action);
    const disabled = !source.can(action);
    // A long time stays within reach of the + button without making the slider too coarse.
    const max = sliderMax ? Math.min(range.max, Math.max(sliderMax, value)) : range.max;
    const at = (v: number) => clamp(((v - range.min) / (max - range.min)) * 100, { min: 0, max: 100 });
    const rest = "color-mix(in srgb, var(--primary-text-color) 14%, transparent)";
    // Humidity fills from its zero, in the middle; the others from the left.
    const signedScale = range.min < 0;
    const [from, to] = signedScale ? [at(Math.min(0, value)), at(Math.max(0, value))] : [0, at(value)];
    const color = !signedScale ? "var(--primary-text-color)" : value < 0 ? "var(--xbo-dry)" : "var(--xbo-steam)";
    const track = `linear-gradient(90deg, ${rest} ${from}%, ${color} ${from}% ${to}%, ${rest} ${to}%)`;
    const step = (by: number) => this._set(action, clamp(value + by * range.step, range));
    const input = (event: Event) => Number((event.target as HTMLInputElement).value);
    return html`<div class="setting">
      <div class="line"><span>${label}</span><output>${text}</output></div>
      <div class="slide">
        <button class="icon" aria-label="${t("less")} : ${label}" ?disabled=${disabled || value <= range.min}
          @click=${() => step(-1)}>${icon(mdiMinus)}</button>
        <input type="range" aria-label=${label} aria-valuetext=${text} style="--track:${track}"
          min=${range.min} max=${max} step=${range.step} .value=${String(value)} ?disabled=${disabled}
          @input=${(event: Event) => this._set(action, input(event), false)}
          @change=${(event: Event) => this._set(action, input(event))} />
        <button class="icon" aria-label="${t("more")} : ${label}" ?disabled=${disabled || value >= range.max}
          @click=${() => step(1)}>${icon(mdiPlus)}</button>
      </div>
    </div>`;
  }

  private _renderPresets(): TemplateResult {
    const t = this._t;
    return html`<section>
      <h3>${t("presets")}</h3>
      <div class="presets">
        ${PRESETS.map((preset) => html`<button @click=${() => this._preset(preset)}>
          ${t(preset.key)}
          <small><span>${preset.temperature} °C</span> · <span>${signed(preset.humidity)} %</span> ·
            <span>${preset.core ? `${t("core_short")} ${preset.core} °C` : `${preset.duration} min`}</span></small>
        </button>`)}
      </div>
    </section>`;
  }

  private _renderConverter(settable: boolean): TemplateResult {
    const t = this._t;
    const value = fromConventional(this._conventional)!;
    const step = (by: number) => (this._conventional = clamp(this._conventional + by, { min: 120, max: 230 }));
    return html`<section>
      <h3>${t("converter")}</h3>
      <div class="convert">
        <button class="icon" aria-label="${t("less")} : ${t("converter")}" @click=${() => step(-5)}>${icon(mdiMinus)}</button>
        <b>${this._conventional} °C</b>
        <button class="icon" aria-label="${t("more")} : ${t("converter")}" @click=${() => step(5)}>${icon(mdiPlus)}</button>
        ${settable
          ? html`<button @click=${() => this._set("set_temperature", value)}>${t("apply", { value })}</button>`
          : html`<span>${t("on_xbo", { value })}</span>`}
      </div>
    </section>`;
  }

  private _renderConsumption(): TemplateResult | typeof nothing {
    const t = this._t;
    const { power, energy } = this._config!;
    if (this._kind === "demo") return nothing;
    const watts = wattsOf(this.hass!.states[power ?? ""]);
    const meter = this.hass!.states[energy ?? ""];
    const kwh = kwhOf(meter);
    const run = kwh === undefined ? undefined : this._lastRun;
    const rows = run && this._readings?.start === run.start ? this._readings.rows : [];
    const used = run && rows.length ? usedBy(run, [...rows, [kwh!, Date.parse(meter.last_changed)]]) : undefined;
    if (watts === undefined && used === undefined) return nothing;
    const number = (value: number, digits: number) =>
      value.toLocaleString(this.hass?.locale?.language ?? this.hass?.language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return html`<section>
      <div class="line"><h3>${t("consumption")}</h3>
        ${watts === undefined ? nothing : html`<output>${watts < 999.5 ? `${number(watts, 0)} W` : `${number(watts / 1000, 1)} kW`}</output>`}</div>
      ${used === undefined ? nothing
        : html`<div class="hint">${run!.end === undefined ? t("used_now") : t("used_last", { time: this._time(run!.end) })} ${number(used, 2)} kWh</div>`}
    </section>`;
  }

  private _renderCare({ cleaningLeft, filterDays }: Oven): TemplateResult | typeof nothing {
    const t = this._t;
    if (cleaningLeft === undefined && filterDays === undefined) return nothing;
    return html`<section>
      ${cleaningLeft === undefined
        ? nothing
        : cleaningLeft <= 0
          ? html`<div class="due">${t("cleaning_due")}</div>`
          : html`<div class="line"><h3>${t("cleaning_left")}</h3><output>${Math.round(cleaningLeft)} %</output></div>
              <div class="meter"><div style="width:${clamp(cleaningLeft, { min: 0, max: 100 })}%"></div></div>`}
      ${filterDays === undefined
        ? nothing
        : filterDays <= 0
          ? html`<div class="due">${t("filter_due")}</div>`
          : html`<div class="hint">${t("filter", { n: Math.round(filterDays) })}</div>`}
    </section>`;
  }
}

const icon = (path: string) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path} /></svg>`;
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

function clock(seconds: number | undefined): string {
  if (seconds === undefined) return "–";
  const s = Math.ceil(seconds);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(s / 3600);
  const rest = `${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  return hours ? `${hours}:${rest}` : rest;
}

declare global {
  interface HTMLElementTagNameMap {
    "bora-xbo-card": BoraXboCard;
  }
  interface Window {
    customCards?: { type: string; name: string; description: string; preview?: boolean; documentationURL?: string }[];
  }
}

window.customCards = window.customCards || [];
window.customCards.push({
  type: "bora-xbo-card",
  name: "BORA X BO",
  // Registered on load, before hass: the page's language (set by Home Assistant), else the browser's.
  description: localizer(document.documentElement.lang || navigator.language)("card_description"),
  preview: true,
  documentationURL: "https://github.com/Aarklendoia/ha-bora-xbo-card",
});
