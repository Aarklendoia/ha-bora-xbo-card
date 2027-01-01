import { nothing, svg, type TemplateResult } from "lit";
import { glowOf, sceneOf, type Scene } from "./scene";
import type { Oven } from "./types";

const SPOTS = [160, 104, 216, 52, 268];
const LEVELS = [52, 98, 144];

/** The round grille on the back wall, and the fan that turns behind it. */
const fan = svg`<circle class="hole" cx="160" cy="88" r="53" />
  <g class="blades">${[0, 60, 120, 180, 240, 300].map(
    (angle) => svg`<path transform="rotate(${angle} 160 88)" d="M160 78c8-12 8-26-2-38-9 10-9 26-4 38z" />`,
  )}</g>
  ${[20, 29, 38, 47].map((r, i) => svg`<circle class="grille" cx="160" cy="88" r=${r} stroke-dasharray="${5 + i * 2} 4" />`)}
  <circle class="hub" cx="160" cy="88" r="9" />`;

/** What moves: hot air goes round, steam rises, humid air leaves by the top, water falls. */
function movement(oven: Oven, scene: Scene | undefined, open: boolean): TemplateResult {
  const climate = oven.targetHumidity ?? 0;
  // Not running, the climate set is only announced, in pale.
  const byClimate = !open && !["extract", "wash", "cool", "dry"].includes(scene ?? "");
  const steam = byClimate ? Math.ceil(Math.max(0, climate) / 20) : 0;
  const out = scene === "extract" ? 5 : scene === "dry" ? 3 : byClimate ? Math.ceil(Math.max(0, -climate) / 20) : 0;
  const drops = scene === "wash" ? 14 : scene === "cool" ? 6 : 0;
  return svg`
    ${scene === "air" || scene === "grill" || scene === "dry"
      ? svg`<path class="stream" d="M206 52C244 18 300 30 302 84s-46 78-104 50" />
          <path class="stream" d="M114 124C76 158 20 146 18 92s46-78 104-50" />`
      : nothing}
    ${Array.from({ length: drops }, (_, i) => svg`<path class="drop" style="animation-delay:${-((i * 0.37) % 1.3)}s"
      d="M${Math.round(18 + ((i + 0.5) * 284) / drops)} ${14 + ((i * 7) % 5) * 4}v13" />`)}
    ${scene === "wash"
      ? svg`<path class="pool" d="M-40 166q10-7 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v24H-40z" />
          ${[42, 96, 150, 204, 272].map((x, i) => svg`<circle class="bubble" style="animation-delay:${-i * 0.8}s" cx=${x} cy="162" r=${3 + (i % 3)} />`)}`
      : nothing}
    ${SPOTS.slice(0, steam).map((x, i) => svg`<path class="steam" style="animation-delay:${-i * 0.7}s"
      d="M${x} 138c-11-12 11-22 0-34s11-22 0-34" />`)}
    ${SPOTS.slice(0, out).map((x, i) => svg`<path class="out" style="animation-delay:${-i * 0.3}s" d="M${x} 46V16m-8 9 8-9 8 9" />`)}`;
}

/** The stainless steel cavity, in a 320 × 182 frame. */
function inside(oven: Oven, scene: Scene | undefined, open: boolean): TemplateResult {
  return svg`<rect class="wall" width="320" height="183" />
    <path class="side" d="M0 0h320l-26 14H26zM0 183h320l-26-14H26z" />
    <path class="side deep" d="M0 0l26 14v155L0 183zM320 0l-26 14v155l26 14z" />
    <g style="opacity:${(glowOf(oven.temperature) * 0.36).toFixed(2)}"><rect class="glow" width="320" height="183" /></g>
    ${fan}
    ${[40, 88, 136].map((y) => svg`<rect class="led" x="3" y=${y} width="5" height="16" rx="2" />`)}
    ${LEVELS.map((y) => svg`<path class="rack" d="M4 ${y}l22-3M316 ${y}l-22-3" />`)}
    <path class="inlet" d="M268 15v9l-16 12" />
    ${oven.targetCore === undefined
      ? svg`<path class="probe" d="M30 26h16" /><path class="needle" d="M46 26h44" />`
      : nothing}
    ${scene === "wash" ? nothing : svg`<path class="tray" d="M14 ${LEVELS[2] - 4}h292l-9 9H23z" />`}
    ${oven.targetCore !== undefined
      ? svg`<path class="food" d="M104 140c0-26 22-37 56-37s56 11 56 37z" />
          <path class="probe" d="M30 26c60-4 176 10 190 76" /><path class="needle" d="M220 102l-46 20" />`
      : nothing}
    ${movement(oven, scene, open)}`;
}

/**
 * The door of the X BO below its touch screen, to the proportions of the manual's front view
 * (595 wide, 442 high): black glass without a handle, the window, and the cavity behind it.
 */
export function cavity(oven: Oven): TemplateResult {
  const scene = sceneOf(oven);
  const live = scene !== undefined && oven.phase !== "paused";
  const open = oven.phase === "door_open";
  const lit = open || (oven.light ?? scene !== undefined);
  const frame = (x: number, y: number, width: number, height: number) => svg`<svg x=${x} y=${y} width=${width} height=${height}
    viewBox="0 0 320 183" preserveAspectRatio="none">${inside(oven, scene, open)}</svg>`;
  return svg`<svg class="cavity ${live ? "live" : ""} ${lit ? "lit" : ""}" viewBox="0 0 595 442" aria-hidden="true">
    ${open
      ? svg`<rect class="seal" x="48" y="10" width="499" height="312" rx="8" />${frame(57, 18, 481, 296)}
          <path class="door" d="M34 330h527l30 92H4z" /><path class="pane" d="M112 344h371l20 58H92z" /><path class="edge" d="M4 422h587v9H4z" />`
      : svg`<path class="sheen" d="M0 0h250L60 442H0z" />${frame(86, 58, 424, 243)}
          <rect class="window" x="86" y="58" width="424" height="243" />
          <path class="reflection" d="M330 58h86L296 301h-86z" />
          <text class="mark" x="297.5" y="378" text-anchor="middle">X BO</text>
          <path class="bottom" d="M0 414h595" />`}
  </svg>`;
}
