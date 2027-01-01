import { css } from "lit";

export const styles = css`
  :host {
    --xbo-glass: #101214;
    --xbo-ink: #f3f4f5;
    --xbo-dim: #a3a9ae;
    --xbo-steam: #5aa9d6;
    --xbo-dry: #d98324;
  }
  ha-card {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    container-type: inline-size;
  }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .name { font-size: 1.15em; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hint { font-size: 0.85em; line-height: 1.35; color: var(--secondary-text-color); }
  .error { color: var(--error-color, #c62828); font-size: 0.9em; }

  /* The front of the oven: black glass in every theme */
  .front { background: var(--xbo-glass); color: var(--xbo-ink); border-radius: 5px; overflow: hidden; box-shadow: inset 0 0 0 1.5px #3a4045; }
  .screen { padding: 14px 16px 12px; display: grid; gap: 10px; }
  .phase { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .phase strong { font-size: 1.1em; font-weight: 500; }
  .phase span, .screen .hint { color: var(--xbo-dim); font-size: 0.85em; }
  .values { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .value { min-width: 0; }
  .value .label { display: block; font-size: 0.78em; color: var(--xbo-dim); }
  .value b { font-size: 1.7em; font-weight: 400; line-height: 1.2; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .value small { display: block; color: var(--xbo-dim); font-size: 0.8em; font-variant-numeric: tabular-nums; }
  .value.add b { color: var(--xbo-steam); }
  .value.dry b { color: #eda04c; }
  .details { display: flex; flex-wrap: wrap; gap: 2px 16px; font-size: 0.85em; font-variant-numeric: tabular-nums; }
  .progress { height: 3px; background: #2c3034; }
  .progress div { height: 100%; background: var(--xbo-ink); transition: width 1s linear; }

  .cavity { display: block; width: 100%; height: auto; max-height: 320px; }
  .film { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
  .cavity svg { overflow: hidden; }
  .sheen { fill: #fff; opacity: 0.025; }
  .window { fill: none; stroke: #34393d; stroke-width: 2; }
  .reflection { fill: #fff; opacity: 0.04; }
  .mark { fill: #c9ced2; font-size: 17px; font-weight: 600; letter-spacing: 3px; }
  .bottom { stroke: #2c3034; stroke-width: 2; }
  .wall { fill: #16191b; }
  .side { fill: #1c2023; }
  .deep { fill: #121517; }
  .wall, .side { transition: fill 0.6s; }
  .lit .wall { fill: #85807a; }
  .lit .side { fill: #9c968e; }
  .lit .deep { fill: #6d6862; }
  .glow { fill: #e0521a; }
  .led { fill: #2a2f33; }
  .lit .led { fill: #fff4dc; }
  .hole { fill: #0c0e0f; stroke: #3b4146; }
  .lit .hole { fill: #2b2a29; stroke: #b9b3ab; }
  .blades { fill: #3b4146; transform-origin: 160px 88px; }
  .lit .blades { fill: #d0cac1; }
  .grille { fill: none; stroke: #23282b; stroke-width: 3; }
  .lit .grille { stroke: #77726c; }
  .hub { fill: #30363a; }
  .lit .hub { fill: #b9b3ab; }
  .rack { stroke: #4d545a; stroke-width: 2.5; }
  .lit .rack { stroke: #dad5cd; }
  .inlet { fill: none; stroke: #4d545a; stroke-width: 4; stroke-linecap: round; }
  .lit .inlet { stroke: #d0cac1; }
  .tray { fill: #1d2023; stroke: #5c6268; stroke-width: 1; }
  .lit .tray { fill: #3a3733; stroke: #c9c3ba; }
  .food { fill: #a9693a; }
  .probe { fill: none; stroke: #4d545a; stroke-width: 3; stroke-linecap: round; }
  .needle { stroke: #5c6268; stroke-width: 3; stroke-linecap: round; }
  .lit .probe { stroke: #24211f; }
  .lit .needle { stroke: #f3f4f5; }
  .seal { fill: #050606; }
  .door { fill: #1d2124; stroke: #43494e; }
  .pane { fill: #0b0d0e; stroke: #43494e; }
  .edge { fill: #30363a; }
  .steam, .out { fill: none; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; opacity: 0.35; }
  .steam { stroke: #f2faff; stroke-width: 4; }
  .out { stroke: #ffc277; }
  .stream { fill: none; stroke: #ffd9b0; stroke-width: 3; stroke-linecap: round; stroke-dasharray: 16 20; opacity: 0.35; }
  .drop { stroke: #a9e0ff; stroke-width: 2.5; stroke-linecap: round; opacity: 0.5; }
  .pool { fill: #3f8fbd; opacity: 0.55; }
  .bubble { fill: none; stroke: #d6eefa; stroke-width: 1.5; opacity: 0.6; }
  .live .steam, .live .out, .live .stream { opacity: 0.8; }

  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  button {
    font: inherit; border: none; border-radius: 8px; padding: 9px 16px; min-height: 40px; cursor: pointer;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--primary-text-color);
  }
  button:hover:not(:disabled) { background: color-mix(in srgb, var(--primary-text-color) 14%, transparent); }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  button:disabled { opacity: 0.45; cursor: default; }
  button.primary { background: var(--primary-text-color); color: var(--card-background-color, #fff); font-weight: 500; }
  button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--primary-text-color) 85%, transparent); }
  button.icon { padding: 8px; width: 40px; flex: none; display: inline-grid; place-items: center; }
  button[aria-pressed="true"] { background: var(--primary-text-color); color: var(--card-background-color, #fff); }
  button svg { width: 22px; height: 22px; fill: currentColor; display: block; }

  .confirm { display: grid; gap: 10px; padding: 12px; border-radius: 8px; background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }

  .modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .modes button { padding: 8px 4px; font-size: 0.9em; line-height: 1.2; }
  @container (max-width: 380px) {
    .modes { grid-template-columns: repeat(2, 1fr); }
  }
  .block { display: grid; gap: 8px; }

  .setting { display: grid; gap: 4px; }
  .line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .line output { font-weight: 500; font-variant-numeric: tabular-nums; }
  .slide { display: flex; align-items: center; gap: 8px; }
  .scale { display: flex; justify-content: space-between; margin: 0 48px; }
  .scale .hint { font-size: 0.78em; }
  input[type="range"] {
    appearance: none; -webkit-appearance: none; flex: 1; min-width: 0; margin: 0; height: 40px;
    background: transparent; cursor: pointer;
  }
  input[type="range"]::-webkit-slider-runnable-track { height: 8px; border-radius: 4px; background: var(--track); }
  input[type="range"]::-moz-range-track { height: 8px; border-radius: 4px; background: var(--track); }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; width: 22px; height: 22px; margin-top: -7px; border-radius: 50%;
    background: var(--primary-text-color); border: 3px solid var(--card-background-color, #fff);
  }
  input[type="range"]::-moz-range-thumb {
    width: 16px; height: 16px; border-radius: 50%;
    background: var(--primary-text-color); border: 3px solid var(--card-background-color, #fff);
  }
  input:disabled { opacity: 0.45; cursor: default; }

  section { border-top: 1px solid var(--divider-color); padding-top: 12px; display: grid; gap: 10px; }
  h3 { margin: 0; font-size: 0.95em; font-weight: 500; color: var(--secondary-text-color); }
  .presets { display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); gap: 6px; }
  .presets button { text-align: left; padding: 8px 12px; }
  .presets small { display: block; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .presets small span { white-space: nowrap; }
  .convert { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .convert b { min-width: 4em; text-align: center; font-weight: 500; font-variant-numeric: tabular-nums; }
  .meter { height: 6px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
  .meter div { height: 100%; background: var(--xbo-steam); }
  .due { color: var(--error-color, #c62828); font-weight: 500; }

  @media (prefers-reduced-motion: no-preference) {
    .live .blades { animation: spin 1.6s linear infinite; }
    .live .steam { animation: rise 3.5s ease-in-out infinite; }
    .live .out { animation: leave 1.6s ease-in infinite; }
    .live .stream { animation: flow 1.4s linear infinite; }
    .live .drop { animation: fall 1.3s linear infinite; }
    .live .pool { animation: wave 4s linear infinite; }
    .live .bubble { animation: bubble 4s ease-out infinite; }
    .live .glow { animation: glow 4s ease-in-out infinite; }
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes flow { to { stroke-dashoffset: -36; } }
  @keyframes wave { to { transform: translateX(-40px); } }
  @keyframes glow { 50% { opacity: 0.7; } }
  @keyframes fall {
    0% { opacity: 0; }
    15%, 80% { opacity: 0.9; }
    100% { opacity: 0; transform: translateY(126px); }
  }
  @keyframes bubble {
    0% { opacity: 0; transform: translateY(8px); }
    30% { opacity: 0.8; }
    100% { opacity: 0; transform: translateY(-34px); }
  }
  @keyframes rise {
    0% { opacity: 0; transform: translateY(12px); }
    50% { opacity: 0.8; }
    100% { opacity: 0; transform: translateY(-16px); }
  }
  @keyframes leave {
    0% { opacity: 0; transform: translateY(14px); }
    50% { opacity: 0.9; }
    100% { opacity: 0; transform: translateY(-8px); }
  }
`;
