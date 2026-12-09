import {
  createDefaultWorldConfig,
  generatePlanarGeography,
  type WorldConfig,
} from "@mythos-atlas/core";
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
      <span class="status"><i></i> M1 · PLANAR GEOGRAPHY</span>
    </header>

    <section class="intro">
      <p class="eyebrow">PROCEDURAL CARTOGRAPHY STUDIO</p>
      <h1>Every seed tells<br /><em>a different story.</em></h1>
      <p class="lede">Generate deterministic plate-inspired continents, ocean basins and tectonic relief. No AI. No cloud. Just algorithms.</p>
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
          <option value="dark-fantasy" selected>Dark Fantasy</option>
          <option value="cyberpunk">Cyberpunk</option>
        </select>
        <label for="size">WORLD DETAIL</label>
        <select id="size">
          <option value="128">Standard · 128 × 64</option>
          <option value="256" selected>Detailed · 256 × 128</option>
          <option value="512">High detail · 512 × 256</option>
        </select>
        <button id="generate" class="generate-button">GENERATE WORLD <span>↗</span></button>
        <p class="microcopy">Same seed + same engine version = same geography.</p>
        <div class="divider"></div>
        <div class="section-heading"><span>02 / GENERATION STATUS</span></div>
        <div class="metric"><span>ENGINE</span><b>PLATE-INSPIRED v1</b></div>
        <div class="metric"><span>PROCESSING</span><b>ON THIS DEVICE</b></div>
        <div class="metric"><span>NETWORK</span><b>NOT REQUIRED</b></div>
        <div class="metric"><span>AI SERVICES</span><b>NONE</b></div>
      </aside>

      <section class="map-panel">
        <div class="map-toolbar">
          <div><span class="map-kicker">M1 PLANAR GEOGRAPHY</span><strong id="world-name">THE UNCHARTED REALM</strong></div>
          <span class="coordinates">ATLAS / 001</span>
        </div>
        <div class="map-frame">
          <canvas id="map" width="768" height="384" aria-label="Generated planar geography map"></canvas>
          <div class="map-stamp">M<br /><small>A</small></div>
        </div>
        <div class="map-footer"><span id="map-meta">READY · PLANAR GEOGRAPHY</span><span>MYTHOS ATLAS · CARTOGRAPHY ENGINE</span></div>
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

let rendering = false;

function render() {
  if (rendering) return;
  rendering = true;
  const button = document.querySelector<HTMLButtonElement>("#generate")!;
  button.disabled = true;
  button.textContent = "GENERATING…";

  // Yield once so the status updates before CPU-bound generation starts.
  requestAnimationFrame(() => {
    try {
      const width = Number(sizeInput.value);
      const height = Math.max(32, Math.round(width / 2));
      const config: WorldConfig = createDefaultWorldConfig(seedInput.value.trim() || "UNTITLED");
      config.geometry.width = width;
      config.geometry.height = height;
      config.geometry.aspectRatio = width / height;
      config.quality.preset = width === 128 ? "standard" : width === 256 ? "detailed" : "ultra";

      const world = generatePlanarGeography(config);
      const image = context!.createImageData(width, height);
      const palettes = {
        fantasy: { water: [31, 75, 91], shallow: [47, 105, 116], low: [177, 158, 112], mid: [91, 126, 82], high: [183, 174, 151], peak: [239, 232, 211], boundary: [193, 105, 82] },
        "dark-fantasy": { water: [14, 24, 39], shallow: [25, 43, 58], low: [94, 76, 65], mid: [66, 100, 76], high: [132, 119, 103], peak: [218, 211, 190], boundary: [159, 91, 78] },
        cyberpunk: { water: [8, 25, 48], shallow: [12, 51, 72], low: [26, 78, 83], mid: [25, 112, 91], high: [94, 83, 145], peak: [199, 149, 225], boundary: [244, 89, 167] },
      } as const;
      const palette = palettes[themeInput.value as keyof typeof palettes];

      let landCells = 0;
      let plateBoundaryCells = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const cell = y * width + x;
          const elevation = world.elevation[cell];
          const land = world.landMask[cell] === 1;
          if (land) landCells++;
          if (world.boundaryTypes[cell] !== 0) plateBoundaryCells++;

          let color: readonly number[];
          if (!land) color = elevation < 0.35 ? palette.water : palette.shallow;
          else if (elevation < 0.57) color = palette.low;
          else if (elevation < 0.72) color = palette.mid;
          else if (elevation < 0.88) color = palette.high;
          else color = palette.peak;

          // A restrained tectonic-boundary tint makes the new engine output inspectable.
          if (land && world.boundaryTypes[cell] === 1 && elevation > 0.62 && (x + y) % 3 === 0) {
            color = palette.boundary;
          }

          const grain = ((x * 13 + y * 7) % 5) - 2;
          const index = cell * 4;
          image.data[index] = Math.max(0, Math.min(255, color[0] + grain));
          image.data[index + 1] = Math.max(0, Math.min(255, color[1] + grain));
          image.data[index + 2] = Math.max(0, Math.min(255, color[2] + grain));
          image.data[index + 3] = 255;
        }
      }

      const buffer = document.createElement("canvas");
      buffer.width = width;
      buffer.height = height;
      buffer.getContext("2d")!.putImageData(image, 0, 0);
      context!.clearRect(0, 0, canvas.width, canvas.height);
      context!.imageSmoothingEnabled = true;
      context!.drawImage(buffer, 0, 0, canvas.width, canvas.height);

      const coverage = (landCells / (width * height) * 100).toFixed(1);
      const boundaryCoverage = (plateBoundaryCells / (width * height) * 100).toFixed(1);
      document.querySelector("#world-name")!.textContent = config.seed.toUpperCase().slice(0, 32);
      document.querySelector("#map-meta")!.textContent =
        `SEED: ${config.seed} · ${width}×${height} · LAND ${coverage}% · PLATE BOUNDARIES ${boundaryCoverage}% · ${themeInput.value.toUpperCase()}`;
    } catch (error) {
      console.error(error);
      document.querySelector("#map-meta")!.textContent =
        error instanceof Error ? `GENERATION FAILED · ${error.message}` : "GENERATION FAILED";
    } finally {
      rendering = false;
      button.disabled = false;
      button.innerHTML = 'GENERATE WORLD <span>↗</span>';
    }
  });
}

document.querySelector("#generate")!.addEventListener("click", render);
document.querySelector("#random-seed")!.addEventListener("click", () => {
  seedInput.value = `MYTHOS-${Math.floor(Math.random() * 0xffffffff).toString(16).toUpperCase()}`;
  render();
});
themeInput.addEventListener("change", render);
sizeInput.addEventListener("change", render);
render();
