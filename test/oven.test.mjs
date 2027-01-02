import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";

const bundle = buildSync({
  stdin: { contents: 'export * from "./src/climate"; export * from "./src/cleaning"; export * from "./src/energy"; export * from "./src/scene"; export * from "./src/bora-one-source"; export * from "./src/entity-source"; export * from "./src/local-source";', resolveDir: "." },
  bundle: true, format: "esm", write: false,
}).outputFiles[0].text;
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const { modeOf, climateOf, MODES, fromConventional, EntitySource, LocalSource, DemoSource, findOven, BoraOneSource, sceneOf, glowOf, videoOf, lastCleaning, recorded, wattsOf, kwhOf, lastRun, usedBy, isClosed, readings } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle).toString("base64")
);

test("each mode's climate reads back as that mode", () => {
  for (const mode of MODES) for (const start of [30, 100, 230]) {
    const { temperature, humidity } = climateOf(mode, start);
    assert.equal(modeOf(temperature, humidity), mode);
  }
  assert.equal(modeOf(101, 100), "humid");
});

test("conventional recipes follow table 5.6", () => {
  assert.deepEqual([119, 120, 140, 160, 180, 230, 231].map(fromConventional), [undefined, 115, 130, 145, 160, 210, undefined]);
});

const now = Date.parse("2027-01-01T12:00:00Z");
function connected(states, config = {}) {
  const calls = [];
  const entities = Object.fromEntries(Object.entries(states).map(([key, [id]]) => [key, id]));
  const hass = {
    states: Object.fromEntries(Object.values(states).map(([id, state, attributes = {}]) => [id, { entity_id: id, state, attributes }])),
    callService: async (...call) => calls.push(call),
  };
  return { source: new EntitySource(hass, { entities, ...config }), calls };
}

test("unknown states never become numbers", () => {
  const { source } = connected({ temperature: ["sensor.t", "unknown"], humidity: ["sensor.h", ""], phase: ["sensor.p", "idle"] });
  const oven = source.read(now);
  assert.equal(oven.temperature, undefined);
  assert.equal(oven.humidity, undefined);
});

test("time left from a timer, a timestamp and a duration", () => {
  const left = (...entity) => connected({ remaining: entity }).source.read(now).remaining;
  assert.equal(left("timer.x", "active", { finishes_at: "2027-01-01T12:10:00Z" }), 600);
  assert.equal(left("timer.x", "idle"), undefined);
  assert.equal(left("sensor.x", "2027-01-01T12:01:00Z"), 60);
  assert.equal(left("sensor.x", "90", { unit_of_measurement: "s" }), 90);
  assert.equal(left("sensor.x", "2", { unit_of_measurement: "min" }), 120);
});

test("phases are mapped, and an unreachable oven says so", () => {
  const phase = (state, config) => connected({ phase: ["sensor.p", state] }, config).source.read(now).phase;
  assert.equal(phase("Heating", { phases: { Heating: "preheating" } }), "preheating");
  assert.equal(phase("unavailable"), "unavailable");
  assert.equal(connected({ light: ["light.x", "unavailable"] }).source.read(now).phase, "unavailable");
});

test("commands go to the entity's own service", async () => {
  const { source, calls } = connected({
    target_humidity: ["input_number.h", "0"], open_door: ["cover.d", "closed"], start: ["script.s", "off"],
    target_core_temperature: ["number.c", "0", { min: 0, max: 99 }], stop: ["button.x", "unknown"],
  });
  await source.run("set_humidity", -40);
  await source.run("open_door");
  await source.run("start");
  await source.run("stop");
  assert.deepEqual(calls, [
    ["input_number", "set_value", { entity_id: "input_number.h", value: -40 }],
    ["cover", "open_cover", { entity_id: "cover.d" }],
    ["script", "turn_on", { entity_id: "script.s" }],
    ["button", "press", { entity_id: "button.x" }],
  ]);
  assert.equal(source.read(now).targetCore, undefined);
  assert.equal(source.can("clear_core"), true);
  assert.equal(source.range("set_core").min, 30);
  assert.equal(source.can("light"), false);
});

test("an oven that is not connected reports no measure, and its countdown survives a reload", async () => {
  const source = new LocalSource();
  await source.run("set_duration", 10);
  await source.run("start");
  const oven = new LocalSource().read(Date.now());
  assert.equal(oven.phase, "cooking");
  assert.ok(oven.remaining > 590 && oven.remaining <= 600);
  for (const key of ["temperature", "humidity", "core", "light"]) assert.equal(oven[key], undefined);
  assert.equal(source.can("open_door"), false);
  assert.equal(source.read(Date.now() + 11 * 60_000).phase, "done");
  assert.equal(source.read(Date.now() + 120 * 60_000).phase, "idle");
  await source.run("set_core", 85);
  assert.equal(source.read(Date.now()).remaining, undefined);
});

test("the demonstration draws the steam out before opening, then cooks on", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const source = new DemoSource();
  const run = (s) => { let oven; for (let i = 0; i < s; i++) { t.mock.timers.tick(1000); oven = source.read(Date.now()); } return oven; };
  await source.run("start");
  assert.equal(run(2).phase, "preheating");
  assert.equal(run(25).phase, "cooking");
  await source.run("set_temperature", 60);
  assert.equal(run(1).phase, "cooldown");
  await source.run("open_door");
  assert.equal(run(5).phase, "extracting");
  assert.equal(run(6).phase, "door_open");
  assert.equal(run(10).phase, "cooldown");
  assert.equal(run(60).phase, "done");
});

/** An X BO as ha-bora-one exposes it, next to one of its cooktops. */
function boraOne(states) {
  const hass = { states: {}, entities: {}, calls: [] };
  const add = (device, key, state, attributes = {}) => {
    const entity_id = `sensor.${device}_${key}_renamed`;
    hass.states[entity_id] = { entity_id, state, attributes };
    hass.entities[entity_id] = { entity_id, device_id: device, platform: "bora_one", translation_key: key };
  };
  add("cooktop", "status", "cooking");
  add("oven", "oven_program", "none");
  for (const [key, value] of Object.entries(states)) add("oven", key, ...[value].flat());
  hass.callService = async (...call) => hass.calls.push(call);
  return { hass, source: new BoraOneSource(hass, findOven(hass)) };
}

test("BORA One: the oven is found beside a cooktop, and only when there is one", () => {
  const { hass } = boraOne({ status: "off" });
  assert.equal(findOven(hass).status, "sensor.oven_status_renamed");
  assert.equal(findOven({ states: {}, entities: {} }), undefined);
  for (const [id, entry] of Object.entries(hass.entities)) if (entry.device_id === "oven") delete hass.entities[id];
  assert.equal(findOven(hass), undefined);
});

test("BORA One: an automatic programme with the probe", () => {
  const { source } = boraOne({
    status: "cooking", oven_program: "automatic_cooking", oven_program_name: "Automatic program", oven_cooking_step: "CombiSteam",
    oven_temperature: "149", oven_target_temperature: "150", oven_humidity: "38", oven_target_humidity: "40",
    core_temperature: "51.2", target_core_temperature: "53", program_progress: "42", error: "none",
    step_end: "2027-01-01T12:05:00+00:00", program_end: "2027-01-01T12:30:00+00:00", egg_timer_end: "unknown",
  });
  const oven = source.read(now);
  assert.deepEqual(
    [oven.phase, oven.targetTemperature, oven.targetHumidity, oven.targetCore, oven.remaining, oven.stepRemaining, oven.progress, oven.error],
    ["cooking", 150, 40, 53, 1800, 300, 42, undefined],
  );
});

test("BORA One: manual hot air has no humidity, and counts on its step", () => {
  const { source } = boraOne({
    status: "cooking", oven_program: "manual_cooking", oven_target_temperature: "220", oven_target_humidity: "unknown",
    step_end: "2027-01-01T12:10:00+00:00", program_end: "unknown", program_progress: "0", target_core_temperature: "unknown",
  });
  const oven = source.read(now);
  assert.equal(oven.targetHumidity, undefined);
  assert.equal(oven.remaining, 600);
  assert.equal(oven.stepRemaining, undefined);
  assert.equal(oven.progress, undefined);
});

test("BORA One: phases", () => {
  const phase = (states) => boraOne(states).source.read(now).phase;
  assert.equal(phase({ status: "standby", oven_program_name: "—" }), "idle");
  assert.equal(phase({ status: "standby", oven_program_name: "Shutdown program", programme_result: "finished" }), "shutdown");
  assert.equal(phase({ status: "standby", programme_result: "finished" }), "done");
  assert.equal(phase({ status: "standby", programme_result: "stopped" }), "idle");
  assert.equal(phase({ status: "cooking", oven_program: "cleaning" }), "cleaning");
  assert.equal(phase({ status: "paused", door: "unknown" }), "paused");
  assert.equal(phase({ status: "off", bluetooth_connection: "off" }), "released");
  assert.equal(phase({ status: "unavailable" }), "unavailable");
});

test("BORA One: stops, and does nothing else", async () => {
  const { hass, source } = boraOne({ status: "cooking", stop_program: "unknown" });
  await source.run("stop");
  assert.deepEqual(hass.calls, [["button", "press", { entity_id: "sensor.oven_stop_program_renamed" }]]);
  for (const action of ["start", "set_temperature", "open_door", "light"]) {
    assert.equal(source.can(action), false);
    await assert.rejects(source.run(action));
  }
  assert.equal(boraOne({ status: "off", stop_program: "unavailable" }).source.can("stop"), false);
});

test("BORA One: Fahrenheit is brought back to the oven's Celsius", () => {
  const { source } = boraOne({ status: "cooking", oven_temperature: ["302", { unit_of_measurement: "°F" }] });
  assert.equal(source.read(now).temperature, 150);
});

test("BORA One: an intensive cleaning, as an X BO reports it", () => {
  const { hass, source } = boraOne({
    status: "cooking", oven_program: "cleaning", oven_program_name: "Maintenance program", oven_temperature: "65",
    core_temperature: "65.0", program_progress: "0", program_end: "unknown", step_end: "unknown", target_core_temperature: "unknown",
  });
  hass.states["sensor.oven_oven_program_renamed"].last_changed = "2027-01-01T11:43:00+00:00";
  const oven = source.read(now);
  assert.deepEqual([oven.phase, oven.temperature, oven.elapsed, oven.remaining, oven.core], ["cleaning", 65, 1020, undefined, undefined]);
});

/** The oven on 2027-01-01, as recorded; Home Assistant was restarted at 14:58, during the cleaning. */
const at = (time) => Date.parse(`2027-01-01T${time}+01:00`);
const PROGRAM = [["none", at("13:18:12")], ["unavailable", at("13:20:44")], [null, at("13:20:45")], ["none", at("13:21:58")], ["cleaning", at("13:22:20")]];
const STATUS = [["off", at("13:19:08")], ["standby", at("13:19:34")], ["standby", at("13:21:58")], ["cooking", at("13:22:20")]];

/** That oven seen at a given time, with each entity's state and the time it took it. */
function cleaned(time, program, status, { minutes, history = { program: PROGRAM, status: STATUS }, ...states } = {}) {
  const { hass } = boraOne({ status: status[0], oven_program: program[0], ...states });
  hass.states["sensor.oven_oven_program_renamed"].last_changed = new Date(at(program[1])).toISOString();
  hass.states["sensor.oven_status_renamed"].last_changed = new Date(at(status[1])).toISOString();
  return new BoraOneSource(hass, findOven(hass), history, minutes).read(at(time));
}

test("a cleaning is timed from its real start, even after a restart", () => {
  const running = (time, options) => cleaned(time, ["cleaning", "14:58:24"], ["cooking", "14:58:24"], options);
  const oven = running("15:22:20");
  assert.deepEqual([oven.phase, oven.elapsed, oven.estimatedEnd], ["cleaning", 7200, at("17:25:20")]);
  assert.equal(running("17:25:40").estimatedEnd, undefined);
  assert.equal(running("17:25:40").elapsed, 4 * 3600 + 200);
  assert.equal(running("15:22:20", { minutes: 0 }).estimatedEnd, undefined);
  // Without the recorder, the entity's own last change is all there is.
  const alone = { program: [], status: [] };
  assert.equal(running("15:08:24", { history: alone }).elapsed, 600);
});

test("a drying, announced as a cleaning, is told by its temperature", () => {
  // The oven on 2027-01-02: a reheating, then a drying from 12:28:04 to 12:40:03.
  const next = (time) => at(time) + 24 * 3_600_000;
  const program = [["special_program", next("12:16:32")], ["none", next("12:26:37")], ["cleaning", next("12:28:04")]];
  const status = [["cooking", next("12:16:32")], ["standby", next("12:26:37")], ["cooking", next("12:28:04")]];
  const read = (time, oven_temperature, [kind, state, since] = ["cleaning", "cooking", "12:28:04"], minutes) => {
    const { hass } = boraOne({ status: state, oven_program: kind, oven_program_name: kind === "cleaning" ? "Maintenance program" : "—", oven_temperature });
    for (const key of ["oven_program", "status"]) hass.states[`sensor.oven_${key}_renamed`].last_changed = new Date(next(since)).toISOString();
    return new BoraOneSource(hass, findOven(hass), { program, status }, minutes).read(next(time));
  };
  const seen = (...args) => { const { phase, maybeDrying, estimatedEnd } = read(...args); return [phase, maybeDrying, estimatedEnd]; };
  assert.deepEqual(seen("12:28:25", "107"), ["cleaning", true, undefined]);
  assert.deepEqual(seen("12:33:13", "137"), ["drying", false, next("12:40:04")]);
  assert.deepEqual(seen("12:39:44", "136"), ["drying", false, next("12:40:04")]);
  assert.deepEqual(seen("12:33:13", "137", undefined, 0), ["drying", false, undefined]);
  assert.deepEqual(seen("12:33:13", "unknown"), ["cleaning", true, undefined]);
  // Too long for a drying, even hot.
  assert.deepEqual(seen("12:43:04", "136"), ["cleaning", false, next("16:31:04")]);
  const over = read("12:40:10", "135", ["none", "standby", "12:40:03"]);
  assert.deepEqual([over.phase, over.cleaned], ["idle", undefined]);
});

test("an intensive cleaning started in a hot oven is not taken for a drying", () => {
  const seen = (time, oven_temperature) => {
    const { phase, maybeDrying, estimatedEnd } = cleaned(time, ["cleaning", "13:22:20"], ["cooking", "13:22:20"], { oven_temperature });
    return [phase, maybeDrying, estimatedEnd];
  };
  assert.deepEqual(seen("13:22:26", "130"), ["cleaning", true, undefined]);
  assert.deepEqual(seen("13:27:21", "47"), ["cleaning", false, at("17:25:20")]);
  assert.deepEqual(seen("13:31:03", "32"), ["cleaning", false, at("17:25:20")]);
});

test("no water is drawn before the cleaning is sure", () => {
  assert.equal(sceneOf({ phase: "cleaning", maybeDrying: true }), undefined);
  assert.equal(videoOf({ phase: "cleaning", maybeDrying: true }, { cleaning: "clean" }), undefined);
});

test("a cleaning that went to its end says so, until the oven is switched off", () => {
  const phase = (...args) => { const oven = cleaned(...args); return [oven.phase, oven.cleaned]; };
  const ended = ["none", "17:25:47"];
  assert.deepEqual(phase("17:27:00", ended, ["standby", "17:25:47"]), ["done", true]);
  assert.deepEqual(phase("17:27:00", ended, ["standby", "17:25:47"], { minutes: 0 }), ["idle", undefined]);
  // Stopped after an hour.
  assert.deepEqual(phase("14:30:00", ["none", "14:22:20"], ["standby", "14:22:20"]), ["idle", undefined]);
  // Switched on again later: the programme was "none" all along.
  const history = { program: [...PROGRAM, ["none", at("17:25:47")]], status: [...STATUS, ["standby", at("17:25:47")], ["off", at("17:46:56")]] };
  assert.deepEqual(phase("19:00:00", ended, ["standby", "18:59:00"], { history }), ["idle", undefined]);
});

test("an end that was not seen is not called complete", () => {
  const lost = [...PROGRAM, ["unavailable", at("13:40:00")]];
  assert.equal(lastCleaning({ program: [...lost, ["none", at("18:00:00")]], status: [] }), undefined);
  assert.deepEqual(lastCleaning({ program: [...lost, ["cleaning", at("13:45:00")]], status: [] }), { start: at("13:22:20") });
});

test("the recorder's rows are read, and its silence is no failure", async () => {
  const asked = [];
  const callWS = async (message) => (asked.push(message), { "sensor.p": [{ s: "cleaning", lu: 20, lc: 10 }, { s: "none", lu: 30 }] });
  assert.deepEqual(await recorded({ callWS }, "sensor.p", "sensor.s"), { program: [["cleaning", 10_000], ["none", 30_000]], status: [] });
  assert.deepEqual(asked[0].entity_ids, ["sensor.p", "sensor.s"]);
  const none = { program: [], status: [] };
  assert.deepEqual(await recorded({ callWS: async () => { throw new Error(); } }, "sensor.p", "sensor.s"), none);
  assert.deepEqual(await recorded({}, "sensor.p", "sensor.s"), none);
});

test("BORA One: the shutdown tells its time left", () => {
  const shutdown = (step_end) => boraOne({ status: "standby", oven_program_name: "Shutdown program", step_end }).source.read(now);
  assert.deepEqual([shutdown("2027-01-01T12:10:00Z").phase, shutdown("2027-01-01T12:10:00Z").remaining], ["shutdown", 600]);
  assert.equal(shutdown("2027-01-01T12:00:00Z").remaining, undefined);
});

test("BORA One: no time running beside a time left", () => {
  const { hass, source } = boraOne({ status: "cooking", oven_program: "manual_cooking", step_end: "2027-01-01T12:10:00+00:00" });
  hass.states["sensor.oven_oven_program_renamed"].last_changed = "2027-01-01T11:43:00+00:00";
  assert.equal(source.read(now).elapsed, undefined);
});

test("each programme has its scene, and an oven at rest has none", () => {
  const scene = (phase, targetHumidity) => sceneOf({ phase, targetHumidity });
  assert.deepEqual(
    [scene("cleaning"), scene("drying"), scene("cooldown", 40), scene("extracting", 40), scene("cooking", 40), scene("cooking", -60), scene("cooking"), scene("paused", 20)],
    ["wash", "dry", "cool", "extract", "steam", "grill", "air", "steam"],
  );
  for (const phase of ["off", "idle", "waiting", "done", "door_open", "unavailable"]) assert.equal(scene(phase, 40), undefined);
  assert.deepEqual([undefined, 20, 135, 230, 300].map(glowOf), [0, 0, 0.5, 1, 1]);
});

test("the user's videos go by climate, then by phase, and are optional", () => {
  const videos = { cleaning: "clean", steam: "steam", cooking: "cook", preheating: "heat", paused: "pause" };
  const video = (phase, targetHumidity) => videoOf({ phase, targetHumidity }, videos);
  assert.deepEqual(
    [video("cleaning"), video("cooking", 40), video("cooking", -60), video("cooking"), video("preheating", 40), video("paused", 40), video("paused"), video("idle", 40)],
    ["clean", "steam", "cook", "cook", "heat", "steam", "pause", undefined],
  );
  assert.equal(videoOf({ phase: "cleaning" }, undefined), undefined);
  assert.equal(videoOf({ phase: "cooking" }, { hot_air: "air" }), "air");
});

test("what a programme used, from a meter read every minute", () => {
  // The oven and its meter on 2027-01-02: two reheatings, then a drying.
  const program = [["none", at("10:30:00")], ["special_program", at("12:05:44")], ["none", at("12:15:39")], ["special_program", at("12:16:32")], ["none", at("12:26:37")]];
  const dry = lastRun(program.slice(0, 3));
  assert.deepEqual(dry, { start: at("12:05:44"), end: at("12:15:39") });
  assert.deepEqual(lastRun(program.slice(0, 2)), { start: at("12:05:44") });
  assert.deepEqual(lastRun(program), { start: at("12:16:32"), end: at("12:26:37") });
  assert.equal(lastRun([["none", 0]]), undefined);
  // Home Assistant restarted during a programme.
  assert.deepEqual(lastRun([["cleaning", 10], ["unavailable", 20], [null, 21], ["cleaning", 30]]), { start: 10 });
  const meter = [[40.43036, at("12:05:44")], [40.45264, at("12:06:00")], [40.66517, at("12:15:01")], [40.66751, at("12:16:01")], [40.68914, at("12:17:01")]];
  assert.equal(usedBy(dry, meter).toFixed(3), "0.237");
  assert.equal(isClosed(meter.slice(0, 3), dry), false);
  assert.equal(isClosed(meter, dry), true);
  assert.equal(usedBy(dry, []), undefined);
  assert.equal(usedBy({ start: 0 }, [[5, 0], [5.5, 1], [0.2, 2]]).toFixed(2), "0.70");
});

test("meters are read in their unit, and a silent one says nothing", async () => {
  const sensor = (state, unit_of_measurement) => ({ entity_id: "sensor.m", state, attributes: { unit_of_measurement } });
  assert.deepEqual([wattsOf(sensor("-1.3", "W")), wattsOf(sensor("3.4", "kW")), wattsOf(sensor("unavailable", "W")), wattsOf(sensor("5", "A")), wattsOf(undefined)], [0, 3400, undefined, undefined, undefined]);
  assert.deepEqual([kwhOf(sensor("1500", "Wh")), kwhOf(sensor("", "kWh"))], [1.5, undefined]);
  const callWS = async () => ({ "sensor.m": [{ s: "1000", lu: 1 }, { s: "unavailable", lu: 2 }, { s: "2000", lu: 3 }] });
  assert.deepEqual(await readings({ callWS }, sensor("2000", "Wh"), 0), [[1, 1000], [2, 3000]]);
  assert.deepEqual(await readings({ callWS: async () => { throw new Error(); } }, sensor("1", "kWh"), 0), []);
});
