import { nothing, svg, type TemplateResult } from "lit";
import { glowOf, sceneOf, type Scene } from "./scene";
import type { Oven } from "./types";

// Drawn after the figures of the manual (3.1, 3.4, 4.1 and 4.2), in millimetres: the opening of
// the cavity is 480 × 308, the glass of the door 547 × 417 inside its bevelled frame.
const CX = 240;
const CY = 150;
const SPOTS = [240, 150, 330, 90, 390];
/** Height of a rack at the front and at the back. */
const LEVELS = [[74, 88], [152, 150], [230, 212]];

const at = (radius: number, degrees: number): string => {
  const angle = (degrees * Math.PI) / 180;
  return `${(CX + radius * Math.cos(angle)).toFixed(1)} ${(CY + radius * Math.sin(angle)).toFixed(1)}`;
};
const arc = (radius: number, from: number, to: number): string => `M${at(radius, from)}A${radius} ${radius} 0 0 1 ${at(radius, to)}`;

/** The slots of the round grille: rings in four sectors, between the arms of an X. */
const SLOTS = [0, 90, 180, 270]
  .flatMap((sector) => [20, 29, 38, 47, 56, 65].map((radius) => {
    const half = 45 - (9 / radius) * 57;
    return half > 4 ? arc(radius, sector - half, sector + half) : "";
  }))
  .join("");

const defs = svg`<defs>
  <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#c9c6c1" /><stop offset=".45" stop-color="#a5a29d" /><stop offset=".6" stop-color="#b6b3ae" /><stop offset="1" stop-color="#85827d" />
  </linearGradient>
  <linearGradient id="left" x1="0" x2="1"><stop offset="0" stop-color="#57544f" /><stop offset="1" stop-color="#9b9893" /></linearGradient>
  <linearGradient id="right" x1="1" x2="0"><stop offset="0" stop-color="#484541" /><stop offset="1" stop-color="#8a8782" /></linearGradient>
  <linearGradient id="roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f3d3a" /><stop offset="1" stop-color="#7b7873" /></linearGradient>
  <linearGradient id="floor" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#605d58" /><stop offset="1" stop-color="#a19e98" /></linearGradient>
  <radialGradient id="disc" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#d9d6d1" /><stop offset=".7" stop-color="#a19e99" /><stop offset="1" stop-color="#75726d" /></radialGradient>
  <linearGradient id="tube" x1="0" x2="1"><stop offset="0" stop-color="#7c7974" /><stop offset=".4" stop-color="#f1efeb" /><stop offset="1" stop-color="#6b6863" /></linearGradient>
  <linearGradient id="enamel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26272a" /><stop offset="1" stop-color="#4a4b4e" /></linearGradient>
  <radialGradient id="roast" cx=".42" cy=".25" r=".85"><stop offset="0" stop-color="#dc9a58" /><stop offset=".6" stop-color="#9f5a2b" /><stop offset="1" stop-color="#54290f" /></radialGradient>
  <radialGradient id="lamp"><stop offset="0" stop-color="#fffaf0" stop-opacity=".85" /><stop offset=".25" stop-color="#fff1d6" stop-opacity=".35" /><stop offset="1" stop-color="#fff1d6" stop-opacity="0" /></radialGradient>
  <radialGradient id="heat" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#ff9a3d" /><stop offset="1" stop-color="#c2380a" /></radialGradient>
  <radialGradient id="puff"><stop offset="0" stop-color="#fff" stop-opacity=".75" /><stop offset=".5" stop-color="#fff" stop-opacity=".3" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6f7" stop-opacity=".75" /><stop offset="1" stop-color="#4c9cc6" stop-opacity=".8" /></linearGradient>
  <radialGradient id="shade" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0" /><stop offset="1" stop-color="#000" stop-opacity=".6" /></radialGradient>
  <linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#25282b" /><stop offset=".35" stop-color="#101214" /><stop offset="1" stop-color="#08090a" /></linearGradient>
  <linearGradient id="flap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0d0e" /><stop offset="1" stop-color="#2a2d30" /></linearGradient>
  <pattern id="holes" width="6" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#2f2d2a" /></pattern>
  <mask id="slots"><path d=${SLOTS} fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" /></mask>
</defs>`;

/** The stainless steel cavity, empty and lit: what stands still. */
const steel = svg`
  <path d="M0 0h480l-74 42H74z" fill="url(#roof)" />
  <path d="M0 308h480l-74-46H74z" fill="url(#floor)" />
  <path d="M0 0l74 42v220L0 308z" fill="url(#left)" />
  <path d="M480 0l-74 42v220l74 46z" fill="url(#right)" />
  <rect x="74" y="42" width="332" height="220" fill="url(#steel)" />
  <rect x="74" y="42" width="332" height="220" fill="none" stroke="#5e5b57" stroke-opacity=".6" />
  <path d="M150 268h180l26 26H124z" fill="#8f8c86" stroke="#5e5b57" /><path d="M154 270h172l21 21H133z" fill="url(#holes)" />
  ${[0, 1, 2, 3, 4, 5].map((i) => svg`<rect x=${98 + i * 49} y="48" width="38" height="4" rx="2" fill="#34322f" />`)}
  <circle cx=${CX} cy=${CY + 2} r="98" fill="#000" opacity=".22" />
  <circle cx=${CX} cy=${CY} r="96" fill="url(#disc)" stroke="#6b6863" />
  <circle cx=${CX} cy=${CY} r="86" fill="none" stroke="#6b6863" stroke-opacity=".7" />
  <circle cx=${CX} cy=${CY} r="85" fill="none" stroke="#fff" stroke-opacity=".35" />`;

/** Pipes, rails, lamps and the probe's holder, in front of the fan. */
const fittings = svg`
  <rect x="234" y="58" width="12" height="52" rx="6" fill="url(#tube)" stroke="#55524e" stroke-width=".7" />
  <g transform="rotate(48 ${CX} ${CY})"><rect x="234" y="56" width="12" height="52" rx="6" fill="url(#tube)" stroke="#55524e" stroke-width=".7" /></g>
  ${LEVELS.map(([front, back]) => [
    svg`<path d="M6 ${front + 4}L70 ${back + 3}M474 ${front + 4}L410 ${back + 3}" stroke="#000" stroke-opacity=".35" stroke-width="4" />`,
    svg`<path d="M6 ${front}L70 ${back}M474 ${front}L410 ${back}" stroke="#dedbd6" stroke-width="3" stroke-linecap="round" />`,
  ])}
  ${[112, 184].map((y) => svg`<path d="M26 ${y - 8}l16 1v16l-16 1z" fill="#fff6e2" stroke="#8f8c86" />`)}
  <path d="M28 36l14 2v14l-14-1z" fill="#fff6e2" stroke="#8f8c86" />`;

/** What moves: hot air goes round, steam rises, humid air leaves by the top, water sprays. */
function movement(oven: Oven, scene: Scene | undefined, open: boolean): TemplateResult {
  const climate = oven.targetHumidity ?? 0;
  // Not running, the climate set is only announced, in pale.
  const byClimate = !open && !["extract", "wash", "cool", "dry"].includes(scene ?? "");
  const steam = byClimate ? Math.ceil(Math.max(0, climate) / 20) : 0;
  const out = scene === "extract" ? 5 : scene === "dry" ? 3 : byClimate ? Math.ceil(Math.max(0, -climate) / 20) : 0;
  const drops = scene === "wash" ? 16 : scene === "cool" ? 8 : 0;
  return svg`
    ${scene === "air" || scene === "grill" || scene === "dry"
      ? [0, 120, 240].map((turn) => svg`<path class="stream" d="${arc(108, turn, turn + 95)}" />`)
          .concat([30, 210].map((turn) => svg`<path class="stream far" d="M${at(112, turn)}Q${at(190, turn + 28)} ${at(150, turn + 62)}" />`))
      : nothing}
    ${scene === "wash"
      ? [10, 42, 75, 105, 138, 170, 200, 228, 262, 290, 318, 346].map((turn, i) => svg`<path class="spray" style="animation-delay:${-i * 0.13}s"
          d="M${at(72, turn)}L${at(185, turn + 9)}" />`)
      : nothing}
    ${Array.from({ length: drops }, (_, i) => svg`<path class="drop" style="animation-delay:${-((i * 0.77) % 2.4)}s"
      d="M${Math.round(24 + ((i + 0.5) * 432) / drops)} ${20 + ((i * 7) % 5) * 9}v${8 + (i % 3) * 5}" />`)}
    ${scene === "wash"
      ? svg`<path class="pool" fill="url(#water)" d="M-60 262q15-7 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0v50H-60z" />
          ${[60, 128, 205, 286, 352, 424].map((x, i) => svg`<circle class="bubble" style="animation-delay:${-i * 0.7}s" cx=${x} cy="264" r=${4 + (i % 3) * 2} />`)}`
      : nothing}
    ${SPOTS.slice(0, steam).flatMap((x, i) => [0, 1, 2].map((n) => svg`<ellipse class="steam" style="animation-delay:${-(i * 0.9 + n * 1.5)}s"
      cx=${x + (n - 1) * 16} cy=${200 - n * 46} rx=${46 - n * 5} ry=${34 - n * 3} fill="url(#puff)" />`))}
    ${SPOTS.slice(0, out).map((x, i) => svg`<g class="out" style="animation-delay:${-i * 0.35}s"><ellipse cx=${x} cy="86" rx="38" ry="28" fill="url(#puff)" />
      <path d="M${x} 92V58m-9 10 9-10 9 10" /></g>`)}`;
}

/** The cavity with what is in it. */
function inside(oven: Oven, scene: Scene | undefined, open: boolean): TemplateResult {
  const probed = oven.targetCore !== undefined;
  const tray = open || (scene !== undefined && scene !== "wash");
  return svg`${steel}
    <g mask="url(#slots)"><circle cx=${CX} cy=${CY} r="72" fill="#1b1a18" />
      <g class="blades">${[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => svg`<path transform="rotate(${turn} ${CX} ${CY})" d="M${CX} ${CY}q22-34 6-72h16q12 40-22 72z" />`)}</g></g>
    ${fittings}
    ${probed
      ? nothing
      : svg`<path d="M164 33C240 27 300 26 350 30" fill="none" stroke="#1d1c1a" stroke-width="2.5" /><rect x="118" y="28" width="48" height="10" rx="5" fill="#1d1c1a" /><path d="M350 30h38" stroke="#f1efeb" stroke-width="3" stroke-linecap="round" />`}
    ${tray
      ? svg`<path d="M72 214h336l56 24H16z" fill="url(#enamel)" /><path d="M16 238h448l-4 10H20z" fill="#17181a" /><path d="M16 238h448" stroke="#8d8f93" stroke-width="1.2" />`
      : nothing}
    ${probed
      ? svg`<ellipse cx="240" cy="230" rx="98" ry="9" fill="#000" opacity=".45" /><path d="M146 228c-4-44 38-66 94-66s98 22 94 66c-30 9-158 9-188 0z" fill="url(#roast)" />
          <path d="M142 33C300 20 420 70 356 168" fill="none" stroke="#1d1c1a" stroke-width="3" /><path d="M356 168l-22 11" stroke="#1d1c1a" stroke-width="9" stroke-linecap="round" /><path d="M333 179l-60 27" stroke="#f1efeb" stroke-width="3.5" stroke-linecap="round" />`
      : nothing}
    <g style="opacity:${(glowOf(oven.temperature) * 0.42).toFixed(2)}"><rect class="glow" width="480" height="308" fill="url(#heat)" /></g>
    <g class="lamps">${[44, 112, 184].map((y) => svg`<ellipse cx="34" cy=${y} rx="120" ry="76" fill="url(#lamp)" />`)}</g>
    <rect class="dark" width="480" height="308" />
    ${movement(oven, scene, open)}`;
}

/** The door of the X BO below its touch screen: black glass without a handle, and the cavity behind it. */
export function cavity(oven: Oven): TemplateResult {
  const scene = sceneOf(oven);
  const live = scene !== undefined && oven.phase !== "paused";
  const open = oven.phase === "door_open";
  const lit = open || (oven.light ?? scene !== undefined);
  return svg`<svg class="cavity ${live ? "live" : ""} ${lit ? "lit" : ""}" viewBox="0 0 547 417" aria-hidden="true">
    ${defs}
    ${open
      ? svg`<rect width="547" height="417" fill="#0b0c0d" /><rect x="18" y="4" width="511" height="330" rx="10" fill="#1b1d1f" stroke="#3a3e42" />
          <rect x="27" y="10" width="493" height="318" rx="9" fill="#050606" />
          <svg x="34" y="15" width="480" height="308" viewBox="0 0 480 308">${inside(oven, scene, open)}</svg>
          <path d="M28 340h491l28 66H0z" fill="url(#flap)" stroke="#44494d" /><path d="M96 348h355l14 42H82z" fill="#060707" stroke="#34383b" />
          <path d="M96 348h180l-90 42H82z" fill="url(#shine)" opacity=".5" /><path d="M0 406h547v11H0z" fill="#3a3e42" />`
      : svg`<rect width="547" height="417" fill="url(#glass)" />
          <svg x="59" y="59" width="429" height="244" viewBox="14 24 452 257" preserveAspectRatio="none">${inside(oven, scene, open)}
            <rect width="480" height="308" fill="url(#shade)" /></svg>
          <rect x="59" y="59" width="429" height="244" fill="none" stroke="#000" stroke-width="3" /><rect x="57" y="57" width="433" height="248" fill="none" stroke="#3b4044" stroke-width=".8" />
          <path d="M59 59h210L120 303H59z" fill="url(#shine)" opacity=".55" /><path d="M300 59h34L185 303h-34z" fill="url(#shine)" opacity=".35" />
          <path d="M0 0h200L0 330z" fill="#fff" opacity=".025" />
          <text class="mark" x="273.5" y="368" text-anchor="middle">X BO</text>
          <path d="M18 415h50M479 415h50" stroke="#3b4044" stroke-width="2" />`}
  </svg>`;
}
