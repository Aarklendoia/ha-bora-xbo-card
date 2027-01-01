import { RUNNING, type Oven } from "./types";

export type Scene = "wash" | "dry" | "cool" | "extract" | "steam" | "grill" | "air";

/** What goes on in the cavity, as far as the oven tells; nothing when no programme is under way. */
export function sceneOf({ phase, targetHumidity = 0 }: Oven): Scene | undefined {
  if (phase === "cleaning") return "wash";
  if (phase === "drying") return "dry";
  if (phase === "cooldown") return "cool";
  if (phase === "extracting") return "extract";
  if (phase !== "paused" && !RUNNING.includes(phase)) return undefined;
  return targetHumidity > 0 ? "steam" : targetHumidity < 0 ? "grill" : "air";
}

/** Glow of the cavity, from none at 40 °C to full at 230 °C. */
export const glowOf = (temperature: number | undefined): number =>
  temperature === undefined ? 0 : Math.min(1, Math.max(0, (temperature - 40) / 190));
