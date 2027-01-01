import { nothing, svg, type TemplateResult } from "lit";
import { RUNNING, type Oven } from "./types";

/**
 * The cavity behind its glass: three levels, a tray, the fan. Steam rises when the oven adds it,
 * arrows leave by the top when it draws humid air out, and the probe shows when it ends the cooking.
 */
export function cavity(oven: Oven): TemplateResult {
  const running = RUNNING.includes(oven.phase);
  const extracting = oven.phase === "extracting";
  const open = oven.phase === "door_open";
  const climate = oven.targetHumidity ?? 0;
  // Not running, the climate set is only announced, in pale.
  const steam = open || extracting ? 0 : Math.ceil(Math.max(0, climate) / 20);
  const out = extracting ? 5 : open ? 0 : Math.ceil(Math.max(0, -climate) / 20);
  const lit = oven.light ?? (running || oven.phase === "paused");
  const spots = [160, 110, 210, 60, 260];
  return svg`<svg class="cavity ${running || extracting ? "live" : ""} ${lit || open ? "lit" : ""}"
      viewBox="0 0 320 150" aria-hidden="true">
    <rect class="wall" x="4" y="4" width="312" height="142" rx="6" />
    <circle class="fan" cx="160" cy="62" r="26" />
    <g class="blades"><path d="M160 62c-4-12 2-20 9-21 3 8 0 16-9 21zm0 0c12-4 20 2 21 9-8 3-16 0-21-9zm0 0c4 12-2 20-9 21-3-8 0-16 9-21zm0 0c-12 4-20-2-21-9 8-3 16 0 21 9z" /></g>
    ${[46, 82, 118].map((y) => svg`<path class="rack" d="M10 ${y}h14M296 ${y}h14" />`)}
    <path class="tray" d="M24 82h272l-8 9H32z" />
    ${oven.targetCore !== undefined
      ? svg`<path class="food" d="M112 82c0-20 18-28 48-28s48 8 48 28z" />
          <path class="probe" d="M262 6c0 34-22 46-74 62" /><path class="needle" d="M196 65l-34 9" />`
      : nothing}
    ${spots.slice(0, steam).map(
      (x, i) => svg`<path class="steam" style="animation-delay:${-i * 0.7}s"
        d="M${x} 134c-9-10 9-18 0-28s9-18 0-28" />`,
    )}
    ${spots.slice(0, out).map(
      (x, i) => svg`<path class="out" style="animation-delay:${-i * 0.3}s"
        d="M${x} 42V16m-7 8 7-8 7 8" />`,
    )}
    ${open ? svg`<path class="door" d="M4 138h312l-10 10H14z" />` : nothing}
  </svg>`;
}
