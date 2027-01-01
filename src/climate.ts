/** What the X BO can do, from its manual (XBOUMIMFR-10006) and product sheet. */
export const TEMPERATURE = { min: 30, max: 230, step: 1 };
/** Below 0, humid air is drawn out of the cavity; above 0, steam is added. */
export const HUMIDITY = { min: -100, max: 100, step: 20 };
export const DURATION = { min: 1, max: 720, step: 1 };
/** Not given by the manual: a cautious range for the four-point probe. */
export const CORE = { min: 30, max: 100, step: 1 };
/** Cleaning starts only once the cavity is below this temperature. */
export const CLEANING_BELOW = 40;

/** The oven has no heating element to choose: its classic modes are climates. */
export type Mode = "convection" | "humid" | "steam" | "grill";
export const MODES: Mode[] = ["convection", "humid", "steam", "grill"];

export function modeOf(temperature: number, humidity: number): Mode {
  if (humidity < 0) return "grill";
  if (humidity === 0) return "convection";
  return humidity >= 100 && temperature <= 100 ? "steam" : "humid";
}

/** The climate a mode starts from; the manual gives no figure for "humid", 40 % is its apple pie. */
export function climateOf(mode: Mode, temperature: number): { temperature: number; humidity: number } {
  switch (mode) {
    case "convection":
      return { temperature, humidity: 0 };
    case "humid":
      return { temperature, humidity: 40 };
    case "steam":
      return { temperature: Math.min(temperature, 100), humidity: 100 };
    case "grill":
      return { temperature, humidity: -100 };
  }
}

/** Table 5.6: what to set for a recipe written for a conventional oven; undefined outside the table. */
export function fromConventional(temperature: number): number | undefined {
  if (!(temperature >= 120 && temperature <= 230)) return undefined;
  if (temperature < 140) return temperature - 5;
  if (temperature < 160) return temperature - 10;
  if (temperature < 180) return temperature - 15;
  return temperature - 20;
}

export interface Preset {
  key: "broccoli" | "peas" | "apple_pie" | "biscuits" | "small_cakes" | "shortbread";
  temperature: number;
  humidity: number;
  duration?: number;
  core?: number;
}

/** Tables 13.1 and 13.2, the only settings BORA publishes in the manual. Preheating not included. */
export const PRESETS: Preset[] = [
  { key: "broccoli", temperature: 98, humidity: 100, duration: 9 },
  { key: "peas", temperature: 100, humidity: 100, core: 85 },
  { key: "apple_pie", temperature: 150, humidity: 40, core: 90 },
  { key: "biscuits", temperature: 150, humidity: 20, duration: 35 },
  { key: "small_cakes", temperature: 150, humidity: 0, duration: 25 },
  { key: "shortbread", temperature: 150, humidity: 20, duration: 20 },
];

export const clamp = (value: number, range: { min: number; max: number }) =>
  Math.min(range.max, Math.max(range.min, value));
