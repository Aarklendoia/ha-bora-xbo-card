// The card in its ways of working. #dark, #en, #local, #demo, #connected, #automatic, #manual, #cleaning, #early, #drying, #cleaned, #shutdown, #door, #film, #missing, #off for one alone.
import "../dist/bora-xbo-card.js";
customElements.define("ha-card", class extends HTMLElement {
  connectedCallback() {
    Object.assign(this.style, { background: "var(--card-background-color)", borderRadius: "12px", boxShadow: "0 1px 3px rgba(0,0,0,.12)" });
  }
});

const has = (word) => location.hash.includes(word);
if (has("dark")) document.body.classList.add("dark");
const language = has("en") ? "en" : "fr";
document.documentElement.lang = language;

const states = {};
const entities = {};
const add = (key, entity_id, state, attributes = {}) => {
  entities[key] = entity_id;
  states[entity_id] = { entity_id, state: String(state), attributes };
};
add("phase", "sensor.xbo_phase", "Aspiration");
add("program", "sensor.xbo_program", "Gratin dauphinois");
add("temperature", "sensor.xbo_temperature", 176);
add("target_temperature", "number.xbo_temperature", 180, { min: 30, max: 230, step: 1 });
add("humidity", "sensor.xbo_humidity", -12);
add("target_humidity", "number.xbo_humidity", -60, { min: -100, max: 100, step: 20 });
add("core_temperature", "sensor.xbo_core", 51);
add("target_core_temperature", "number.xbo_core", 72, { min: 0, max: 100, step: 1 });
add("light", "light.xbo", "on");
add("open_door", "button.xbo_door", "unknown");
add("open_door_now", "button.xbo_door_now", "unknown");
add("stop", "button.xbo_stop", "unknown");
add("start", "button.xbo_start", "unknown");
add("cleaning_left", "sensor.xbo_cleaning", 0);

// Three X BO of the BORA One integration, after the report in its issue #4.
const registry = {};
const end = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
const oven = (device, values) => {
  for (const [translation_key, state] of Object.entries({ oven_program: "none", error: "none", ...values })) {
    if (translation_key === "since") continue;
    const entity_id = `${translation_key === "stop_program" ? "button" : "sensor"}.${device}_${translation_key}`;
    states[entity_id] = { entity_id, state: String(state), attributes: {}, last_changed: end(values.since ?? -17) };
    registry[entity_id] = { entity_id, device_id: device, platform: "bora_one", translation_key };
  }
};
oven("automatic", {
  status: "cooking", oven_program: "automatic_cooking", oven_program_name: "Automatic program", oven_cooking_step: "CombiSteam",
  oven_temperature: 149, oven_target_temperature: 150, oven_humidity: 38, oven_target_humidity: 40, core_temperature: 47,
  target_core_temperature: 53, program_progress: 42, step_end: end(21), program_end: end(48), stop_program: "unknown",
});
oven("manual", {
  status: "cooking", oven_program: "manual_cooking", oven_program_name: "Classic program", oven_cooking_step: "CombiSteam",
  oven_temperature: 191, oven_target_temperature: 220, oven_humidity: "unknown", oven_target_humidity: "unknown", core_temperature: 192,
  program_progress: 0, step_end: end(24.8), program_end: "unknown", egg_timer_end: end(5), child_lock: "on", stop_program: "unknown",
});
oven("cleaning", {
  status: "cooking", oven_program: "cleaning", oven_program_name: "Maintenance program", oven_temperature: 65, core_temperature: 65,
  program_progress: 0, stop_program: "unknown",
});
oven("early", { status: "cooking", oven_program: "cleaning", oven_program_name: "Maintenance program", oven_temperature: 107, since: -2, stop_program: "unknown" });
oven("drying", { status: "cooking", oven_program: "cleaning", oven_program_name: "Maintenance program", oven_temperature: 136, since: -7, stop_program: "unknown" });
oven("door", {
  status: "cooking", oven_program: "manual_cooking", oven_program_name: "Classic program", oven_temperature: 120, oven_target_temperature: 180,
  oven_target_humidity: 60, step_end: end(12), door: "on", stop_program: "unknown",
});
// Home Assistant restarted 17 minutes ago, in the middle of this cleaning: only the recorder knows its start.
const recorder = {
  "sensor.cleaning_oven_program": [["cleaning", -137]],
  "sensor.cleaned_oven_program": [["cleaning", -260]],
  "sensor.manual_oven_program": [["manual_cooking", -17]],
  "sensor.cleaned_meter": [["40.1", -260], ["42.3", -16]],
  "sensor.manual_meter": [["40.43", -17], ["40.9", -5]],
};
oven("cleaned", { status: "standby", oven_temperature: 88, since: -16 });
oven("shutdown", {
  status: "standby", oven_program_name: "Shutdown program", oven_cooking_step: "Shutdown", oven_temperature: 83, oven_humidity: 50, step_end: end(14),
});
oven("off", { status: "off", stop_program: "unavailable" });

// A meter on the oven's line.
for (const [id, state, unit_of_measurement] of [["manual_power", 3407.6, "W"], ["manual_meter", 41.05, "kWh"], ["cleaned_power", -1.1, "W"], ["cleaned_meter", 42.31, "kWh"]])
  states[`sensor.${id}`] = { entity_id: `sensor.${id}`, state: String(state), attributes: { unit_of_measurement }, last_changed: end(-1) };

const cards = [];
const hass = () => ({
  states: { ...states }, entities: registry, language, locale: { language },
  async callWS({ entity_ids }) {
    return Object.fromEntries(entity_ids.map((id) => [id, (recorder[id] ?? []).map(([s, minutes]) => ({ s, lu: Date.now() / 1000 + minutes * 60 }))]));
  },
  async callService(domain, service, data) {
    document.getElementById("log").textContent += `${domain}.${service} ${JSON.stringify(data)}\n`;
    if (service === "set_value") states[data.entity_id] = { ...states[data.entity_id], state: String(data.value) };
    cards.forEach((card) => (card.hass = hass()));
  },
});
const configs = {
  local: { local: true },
  demo: { demo: true },
  connected: { name: "X BO (entités)", entities, phases: { Aspiration: "extracting" } },
  automatic: { device: "automatic" },
  manual: { device: "manual", power: "sensor.manual_power", energy: "sensor.manual_meter" },
  cleaning: { device: "cleaning" },
  early: { device: "early" },
  drying: { device: "drying" },
  cleaned: { device: "cleaned", power: "sensor.cleaned_power", energy: "sensor.cleaned_meter" },
  shutdown: { device: "shutdown" },
  film: { device: "cleaning", videos: { cleaning: "./film.webm" } },
  missing: { device: "cleaning", videos: { cleaning: "./missing.webm" } },
  door: { device: "door" },
  off: { device: "off" },
};
const only = Object.keys(configs).find(has);
for (const [key, config] of Object.entries(configs)) {
  if (only && key !== only) continue;
  const card = document.createElement("bora-xbo-card");
  card.setConfig({ type: "custom:bora-xbo-card", ...config });
  card.hass = hass();
  document.getElementById("grid").append(card);
  cards.push(card);
  if (key === "demo") card._run("start");
}
