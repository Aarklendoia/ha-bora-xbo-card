import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { ENTITY_KEYS, type BoraXboCardConfig, type EntityKey, type HomeAssistant } from "./types";
import { PLATFORM } from "./bora-one-source";
import { CLEANING_MINUTES } from "./cleaning";
import { localizer, type LocalizeKey } from "./localize";

const NUMBER = ["number", "input_number"];
const BUTTON = ["button", "input_button", "script", "switch", "input_boolean"];
const DOMAINS: Partial<Record<EntityKey, string[]>> = {
  target_temperature: NUMBER,
  target_humidity: NUMBER,
  duration: NUMBER,
  target_core_temperature: NUMBER,
  light: ["light", "switch", "input_boolean"],
  start: BUTTON,
  stop: BUTTON,
  open_door: [...BUTTON, "cover"],
  open_door_now: [...BUTTON, "cover"],
  steam_jet: BUTTON,
};
const FLAGS = { local: false, demo: false, show_presets: true, show_converter: true } as const;
const LABELS: Record<string, LocalizeKey> = {
  name: "config_name",
  demo: "config_demo",
  local: "config_local",
  device: "config_device",
  cleaning_duration: "config_cleaning",
  power: "config_power",
  energy: "config_energy",
  show_presets: "config_presets",
  show_converter: "config_converter",
  entities: "config_entities",
};

@customElement("bora-xbo-card-editor")
export class BoraXboCardEditor extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private _config?: BoraXboCardConfig;

  setConfig(config: BoraXboCardConfig): void {
    this._config = config;
  }

  protected render() {
    if (!this.hass || !this._config) return nothing;
    const t = localizer(this.hass.locale?.language ?? this.hass.language);
    const schema = [
      { name: "name", selector: { text: {} } },
      { name: "device", selector: { device: { integration: PLATFORM } } },
      { name: "cleaning_duration", selector: { number: { min: 0, max: 600, mode: "box", unit_of_measurement: "min" } } },
      ...["power", "energy"].map((name) => ({ name, selector: { entity: { filter: { domain: "sensor", device_class: name } } } })),
      ...Object.keys(FLAGS).map((name) => ({ name, selector: { boolean: {} } })),
      {
        name: "entities",
        type: "expandable",
        title: t("config_entities"),
        schema: ENTITY_KEYS.map((name) => ({
          name,
          selector: { entity: DOMAINS[name] ? { filter: { domain: DOMAINS[name] } } : {} },
        })),
      },
    ];
    return html`<ha-form
      .hass=${this.hass}
      .data=${{ ...FLAGS, cleaning_duration: CLEANING_MINUTES, ...this._config }}
      .schema=${schema}
      .computeLabel=${(item: { name: string }) =>
        ENTITY_KEYS.includes(item.name as EntityKey)
          ? t(`e_${item.name}` as LocalizeKey)
          : LABELS[item.name] ? t(LABELS[item.name]) : item.name}
      @value-changed=${this._changed}
    ></ha-form>`;
  }

  private _changed(event: CustomEvent): void {
    event.stopPropagation();
    const config: Record<string, any> = { ...event.detail.value };
    // Only what differs from the defaults is written to the card's YAML.
    for (const [key, value] of Object.entries(FLAGS)) if (config[key] === value) delete config[key];
    if (config.cleaning_duration === CLEANING_MINUTES) delete config.cleaning_duration;
    for (const key of ["name", "device", "power", "energy"]) if (!config[key]) delete config[key];
    const entities = Object.fromEntries(Object.entries(config.entities ?? {}).filter(([, id]) => id));
    if (Object.keys(entities).length) config.entities = entities;
    else delete config.entities;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }
}
