import type { WorldConfig } from "../foundation/config";
import { createRandomStream } from "../foundation/prng";
import { createDefaultWorldConfig } from "../foundation/config";

export type PlateBoundaryType = 0 | 1 | 2 | 3;
// 0 = interior, 1 = convergent, 2 = divergent, 3 = transform

export type PlanarGeography = {
  width: number;
  height: number;
  elevation: Float32Array;
  plateIds: Uint16Array;
  boundaryTypes: Uint8Array;
  landMask: Uint8Array;
};

type Plate = { x: number; y: number; vx: number; vy: number; continental: boolean };

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function hashLattice(x: number, y: number, seed: number): number {
  let h = Math.imul(x ^ seed, 0x9e3779b1);
  h = Math.imul(h ^ y, 0x85ebca6b);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  return (h >>> 0) / 0xffffffff;
}

function valueNoise(x: number, y: number, scale: number, seed: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const tx = smoothstep(gx - x0);
  const ty = smoothstep(gy - y0);
  const a = hashLattice(x0, y0, seed);
  const b = hashLattice(x0 + 1, y0, seed);
  const c = hashLattice(x0, y0 + 1, seed);
  const d = hashLattice(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function createPlates(config: WorldConfig): Plate[] {
  const count = config.terrain.plateCount;
  const random = createRandomStream(config.seed, "geography.tectonics.plates.v1");
  const width = config.geometry.width;
  const height = config.geometry.height;
  const columns = Math.ceil(Math.sqrt(count * width / height));
  const rows = Math.ceil(count / columns);
  const plates: Plate[] = [];

  for (let i = 0; i < count; i++) {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const cellWidth = 1 / columns;
    const cellHeight = 1 / rows;
    const angle = random.nextFloat() * Math.PI * 2;
    const speed = 0.25 + random.nextFloat() * 0.75;
    plates.push({
      x: (column + 0.2 + random.nextFloat() * 0.6) * cellWidth,
      y: (row + 0.2 + random.nextFloat() * 0.6) * cellHeight,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      continental: random.nextFloat() < 0.42,
    });
  }
  return plates;
}

function percentileThreshold(
  values: Float32Array,
  landCoverage: number,
  minimum: number,
  maximum: number,
): number {
  const histogram = new Uint32Array(2048);
  const range = Math.max(1e-9, maximum - minimum);
  for (let i = 0; i < values.length; i++) {
    const normalized = clamp01((values[i] - minimum) / range);
    const bin = Math.min(histogram.length - 1, Math.floor(normalized * histogram.length));
    histogram[bin]++;
  }
  const targetOceanCount = Math.floor(values.length * (1 - landCoverage));
  let accumulated = 0;
  for (let i = 0; i < histogram.length; i++) {
    accumulated += histogram[i];
    if (accumulated > targetOceanCount) {
      return minimum + ((i + 0.5) / histogram.length) * range;
    }
  }
  return maximum;
}

/**
 * Deterministic first-pass plate-inspired relief.
 * This is a procedural approximation, not a geophysical simulation.
 */
export function generatePlanarGeography(config: WorldConfig): PlanarGeography {
  if (config.geometry.kind !== "planar") throw new Error("M1 currently supports planar geometry only.");
  const { width, height } = config.geometry;
  const cellCount = width * height;
  const plates = createPlates(config);
  const noiseRandom = createRandomStream(config.seed, "geography.tectonics.noise-seeds.v1");
  const noiseSeedA = noiseRandom.nextUint32();
  const noiseSeedB = noiseRandom.nextUint32();
  const noiseSeedC = noiseRandom.nextUint32();

  const elevation = new Float32Array(cellCount);
  const plateIds = new Uint16Array(cellCount);
  const boundaryTypes = new Uint8Array(cellCount);
  const landMask = new Uint8Array(cellCount);
  const raw = new Float32Array(cellCount);
  let rawMinimum = Number.POSITIVE_INFINITY;
  let rawMaximum = Number.NEGATIVE_INFINITY;
  const spacing = Math.sqrt(1 / plates.length);
  // Keep tectonic influence close to the plate interface. Wider bands turn the map into stripes.\n  const boundaryWidth = spacing * 0.055;
  const mountainPower = config.terrain.mountainIntensity;

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      let firstDistance = Number.POSITIVE_INFINITY;
      let secondDistance = Number.POSITIVE_INFINITY;
      let firstIndex = 0;
      let secondIndex = 0;

      for (let p = 0; p < plates.length; p++) {
        const dx = nx - plates[p].x;
        const dy = ny - plates[p].y;
        const distance = dx * dx + dy * dy;
        if (distance < firstDistance) {
          secondDistance = firstDistance;
          secondIndex = firstIndex;
          firstDistance = distance;
          firstIndex = p;
        } else if (distance < secondDistance) {
          secondDistance = distance;
          secondIndex = p;
        }
      }

      const a = plates[firstIndex];
      const b = plates[secondIndex];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.max(1e-8, Math.hypot(dx, dy));
      const nxBoundary = dx / length;
      const nyBoundary = dy / length;
      const closingSpeed = -((b.vx - a.vx) * nxBoundary + (b.vy - a.vy) * nyBoundary);
      const boundaryGap = Math.sqrt(secondDistance) - Math.sqrt(firstDistance);
      const proximity = 1 - smoothstep(boundaryGap / boundaryWidth);
      let boundaryType: PlateBoundaryType = 0;
      if (proximity > 0.08) {
        boundaryType = closingSpeed > 0.18 ? 1 : closingSpeed < -0.18 ? 2 : 3;
      }

      const index = y * width + x;
      plateIds[index] = firstIndex;
      boundaryTypes[index] = boundaryType;

      // Blend plate character across the narrow interface to avoid hard Voronoi seams.\n      const ownBase = a.continental ? 0.14 : -0.14;\n      const neighborBase = b.continental ? 0.14 : -0.14;\n      const continentalBase = ownBase + (neighborBase - ownBase) * proximity * 0.5;
      const convergence = boundaryType === 1 ? proximity * (0.10 + mountainPower * 0.22) : 0;
      const rift = boundaryType === 2 ? -proximity * 0.075 : 0;
      const transformRelief = boundaryType === 3 ? proximity * 0.025 : 0;

      const warpX = (valueNoise(x, y, Math.max(8, width / 7), noiseSeedA) - 0.5) * width * 0.035;
      const warpY = (valueNoise(x + 173, y - 91, Math.max(8, height / 7), noiseSeedB) - 0.5) * height * 0.035;
      const broad = valueNoise(x + warpX, y + warpY, Math.max(8, width / 2.8), noiseSeedA);
      const medium = valueNoise(x + warpX, y + warpY, Math.max(4, width / 10), noiseSeedB);
      const fine = valueNoise(x, y, Math.max(2, width / 42), noiseSeedC);
      const ridged = 1 - Math.abs(2 * medium - 1);
      const mountain = Math.pow(ridged, 2.2) * convergence * 1.7;

      // Broad-scale relief breaks up plate-shaped polygons while plate character remains a subtle geological bias.
      const rawValue = continentalBase + (broad - 0.5) * 0.42 + (medium - 0.5) * 0.13
        + (fine - 0.5) * 0.025 + convergence + rift + transformRelief + mountain;
      raw[index] = rawValue;
      if (rawValue < rawMinimum) rawMinimum = rawValue;
      if (rawValue > rawMaximum) rawMaximum = rawValue;
    }
  }

  // Shift the sea-level contour to honor the requested approximate land coverage.
  const threshold = percentileThreshold(raw, config.terrain.landCoverage, rawMinimum, rawMaximum);
  const reliefScale = Math.max(0.35, rawMaximum - rawMinimum);

  for (let i = 0; i < cellCount; i++) {
    const normalized = clamp01(0.5 + (raw[i] - threshold) / Math.max(0.35, reliefScale) * 0.9);
    elevation[i] = normalized;
    landMask[i] = normalized >= 0.5 ? 1 : 0;
  }

  return { width, height, elevation, plateIds, boundaryTypes, landMask };
}

export function runGeographySelfTests(): { passed: number; names: string[] } {
  const config = createDefaultWorldConfig("M1-GEOGRAPHY-TEST");
  config.geometry.width = 64;
  config.geometry.height = 32;
  config.geometry.aspectRatio = 2;
  config.terrain.plateCount = 7;
  const first = generatePlanarGeography(config);
  const second = generatePlanarGeography(config);
  const names: string[] = [];
  const assert = (condition: boolean, message: string) => { if (!condition) throw new Error(message); names.push(message); };
  assert(first.elevation.length === 2048, "geography raster dimensions");
  assert(first.elevation.every((value, index) => value === second.elevation[index]), "same seed reproduces elevation");
  assert(first.plateIds.every((value, index) => value === second.plateIds[index]), "same seed reproduces plate assignments");
  assert(first.elevation.every((value) => Number.isFinite(value) && value >= 0 && value <= 1), "elevation values remain finite and normalized");
  assert(first.landMask.every((value) => value === 0 || value === 1), "land mask is binary");
  assert(first.plateIds.every((value) => value < config.terrain.plateCount), "plate IDs stay in configured range");
  const actualLandCoverage = first.landMask.reduce((sum, value) => sum + value, 0) / first.landMask.length;
  assert(Math.abs(actualLandCoverage - config.terrain.landCoverage) <= 0.015, "land coverage matches configured target within histogram tolerance");
  const alternate = createDefaultWorldConfig("M1-GEOGRAPHY-OTHER-SEED");
  alternate.geometry.width = 64;
  alternate.geometry.height = 32;
  alternate.geometry.aspectRatio = 2;
  alternate.terrain.plateCount = 7;
  const otherWorld = generatePlanarGeography(alternate);
  assert(first.elevation.some((value, index) => value !== otherWorld.elevation[index]), "different seeds produce different elevation");
  assert(first.boundaryTypes.some((value) => value !== 0), "plate boundary classifications are present");\n  const boundaryCoverage = first.boundaryTypes.reduce((sum, value) => sum + (value === 0 ? 0 : 1), 0) / first.boundaryTypes.length;\n  assert(boundaryCoverage < 0.25, "plate boundary zones remain narrower than 25 percent of the map");
  return { passed: names.length, names };
}
