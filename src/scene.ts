import { RUNNING, type BoraXboCardConfig, type Oven } from "./types";

export type Scene = "wash" | "dry" | "cool" | "extract" | "steam" | "grill" | "air";

/** What goes on in the cavity, as far as the oven tells; nothing when no programme is under way. */
export function sceneOf({ phase, targetHumidity = 0, maybeDrying }: Oven): Scene | undefined {
  if (maybeDrying) return undefined;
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

const CLIMATES = { air: "hot_air", steam: "steam", grill: "grill" } as const;

/** The user's video for what the oven is doing: of its phase, except that a cooking goes by its climate first. */
export function videoOf(oven: Oven, videos: BoraXboCardConfig["videos"]): string | undefined {
  if (oven.maybeDrying) return undefined;
  const scene = sceneOf(oven);
  const climate = scene && scene in CLIMATES ? CLIMATES[scene as keyof typeof CLIMATES] : undefined;
  // Preheating has its own phase, more precise than the climate it leads to.
  if (oven.phase === "preheating" && videos?.preheating) return videos.preheating;
  return (climate && videos?.[climate]) || videos?.[oven.phase] || (climate && videos?.cooking) || undefined;
}
