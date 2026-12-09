import { generateWorld, type PreviewWorldConfig } from "@mythos-atlas/core";
import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Application root was not found.");

app.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <a class="brand" href="#" aria-label="Mythos Atlas home">
        <span class="brand-mark">✦</span>
        <span>MYTHOS <b>ATLAS</b></span>
      </a>
      <span class="status"><i></i> M0 · TERRAIN PREVIEW</span>
    </header>

    <section class="intro">
      <p class="eyebrow">PROCEDURAL CARTOGRAPHY STUDIO</p>
      <h1>Every seed tells<br /><em>a different story.</em></h1>
      <p class="lede">Explore deterministic terrain previews while Mythos Atlas grows into a full world generator. No AI. No cloud. Just algorithms.</p>
    </section>

    <section class="workspace">
      <aside class="controls">
        <div class="section-heading"><span>01 / WORLD PARAMETERS</span><span class="live-dot">● READY</span></div>
        <label for="seed">WORLD SEED</label>
        <div class="seed-row">
          <input id="seed" value="MYTHOS-ATLAS-001" autocomplete="off" spellcheck="false" />
          <button id="random-seed" class="icon-button" title="Random seed" aria-label="Random seed">↻</button>
        </div>
        <label for="theme">CARTOGRAPHIC STYLE</label>
        <select id="theme">
          <option value="fantasy">Classic Fantasy</option>
          <option value="dark-fantasy">Dark Fantasy</option>
          <option value="cyberpunk">Cyberpunk</option>
        </select>
        <label for="size">WORLD DETAIL</label>
        <select id="size">
          <option value="128">Standard · 128 × 128</option>
          <option value="256" selected>Detailed · 256 × 256</option>
          <option value="512">High detail · 512 × 512</option>
        </select>
        <button id="generate" class="generate-button">GENERATE WORLD <span>↗</span></button>
        <p class="microcopy">Same seed + same engine version = same preview terrain.</p>
        <div class="divider"></div>
        <div class="section-heading"><span>02 / GENERATION STATUS</span></div>
        <div class="metric"><span>ENGINE</span><b>DETERMINISTIC</b></div>
        <div class="metric"><span>PROCESSING</span><b>ON THIS DEVICE</b></div>
        <div class="metric"><span>NETWORK</span><b>NOT REQUIRED</b></div>
        <div class="metric"><span>AI SERVICES</span><b>NONE</b></div>
      </aside>

      <section class="map-panel">
        <div class="map-toolbar">
          <div><span class="map-kicker">M0 TERRAIN PREVIEW</span><strong id="world-name">THE UNCHARTED REALM</strong></div>
          <span class="coordinates">ATLAS / 001</span>
        </div>
        <div class="map-frame">
          <canvas id="map" width="768" height="768" aria-label="Generated world terrain preview"></canvas>
          <div class="map-stamp">M<br /><small>A</small></div>
        </div>
        <div class="map-footer"><span id="map-meta">READY · PREVIEW ONLY</span><span>MYTHOS ATLAS · CARTOGRAPHY ENGINE</span></div>
      </section>
    </section>
    <footer><span>MYTHOS ATLAS © 2026</span><span>OPEN SOURCE · APACHE 2.0 · OFFLINE BY DESIGN</span></footer>
  </main>
`;

const seedInput = document.querySelector<HTMLInputElement>("#seed")!;
const themeInput = document.querySelector<HTMLSelectElement>("#theme")!;
const sizeInput = document.querySelector<HTMLSelectElement>("#size")!;
const canvas = document.querySelector<HTMLCanvasElement>("#map")!;
const context = canvas.getContext("2d");
if (!context) throw new Error("Canvas is not supported on this device.");

function render() {
  const size = Number(sizeInput.value);
  const config: PreviewWorldConfig = {
    seed: seedInput.value.trim() || "UNTITLED",
    width: size,
    height: size,
    theme: themeInput.value as PreviewWorldConfig["theme"],
  };
  const world = generateWorld(config);
  const image = context!.createImageData(size, size);
  const palettes = {
    fantasy: { water: [35, 65, 75], low: [198, 177, 126], mid: [92, 116, 78], high: [225, 218, 190] },
    "dark-fantasy": { water: [22, 27, 42], low: [92, 77, 69], mid: [69, 91, 75], high: [177, 166, 157] },
    cyberpunk: { water: [10, 30, 54], low: [31, 83, 91], mid: [28, 105, 91], high: [153, 105, 190] },
  } as const;
  const palette = palettes[config.theme];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = world.elevation[y * size + x];
      const index = (y * size + x) * 4;
      const color = value < 0.12 ? palette.water
        : value < 0.25 ? palette.low
        : value < 0.62 ? palette.mid
        : palette.high;
      const grain = ((x * 13 + y * 7) % 5) - 2;
      image.data[index] = Math.max(0, Math.min(255, color[0] + grain));
      image.data[index + 1] = Math.max(0, Math.min(255, color[1] + grain));
      image.data[index + 2] = Math.max(0, Math.min(255, color[2] + grain));
      image.data[index + 3] = 255;
    }
  }

  const buffer = document.createElement("canvas");
  buffer.width = size;
  buffer.height = size;
  buffer.getContext("2d")!.putImageData(image, 0, 0);
  context!.clearRect(0, 0, canvas.width, canvas.height);
  context!.imageSmoothingEnabled = true;
  context!.drawImage(buffer, 0, 0, canvas.width, canvas.height);
  document.querySelector("#world-name")!.textContent = config.seed.toUpperCase().slice(0, 32);
  document.querySelector("#map-meta")!.textContent = `SEED: ${config.seed} · ${size}² CELLS · ${config.theme.toUpperCase()}`;
}

document.querySelector("#generate")!.addEventListener("click", render);
document.querySelector("#random-seed")!.addEventListener("click", () => {
  seedInput.value = `MYTHOS-${Math.floor(Math.random() * 0xffffffff).toString(16).toUpperCase()}`;
  render();
});
themeInput.addEventListener("change", render);
sizeInput.addEventListener("change", render);
render();
