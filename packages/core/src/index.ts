import { createRandom } from "./foundation/prng";
export type { WorldConfig, LegacyPreviewConfig, PlanarGeometryConfig } from "./foundation/config";
export {
  createDefaultWorldConfig,
  normalizeWorldConfig,
} from "./foundation/config";
export {
  HASH_ALGORITHM_VERSION,
  hash64Bytes,
  hash64Hex,
  hash64String,
  deriveSeed,
} from "./foundation/hash";
export {
  Pcg32,
  createRandom,
  createRandomStream,
} from "./foundation/prng";
export type { JsonPrimitive, JsonValue } from "./foundation/canonical";
export {
  canonicalHash,
  canonicalStringify,
  quantizeUnit,
} from "./foundation/canonical";
export type { Cell, Point2D, WorldGeometry } from "./foundation/geometry";
export { PlanarGeometry } from "./foundation/geometry";
export type { StageDescriptor } from "./foundation/stage";
export { createStableId, createStageCacheKey } from "./foundation/stage";
export { runFoundationSelfTests } from "./foundation/self-test";

/** Temporary terrain preview contract retained for the existing UI; not the final terrain algorithm. */
export type PreviewWorldConfig = {
  seed: string;
  width: number;
  height: number;
  theme: "fantasy" | "dark-fantasy" | "cyberpunk";
};
export type PreviewWorld = { config: PreviewWorldConfig; elevation: Float32Array };

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

function latticeNoise(x: number, y: number, seed: number): number {
  let h = Math.imul(x ^ seed, 0x9e3779b1);
  h = Math.imul(h ^ y, 0x85ebca6b);
  h ^= h >>> 16;
  return (h >>> 0) / 0xffffffff;
}

function valueNoise(x: number, y: number, scale: number, seed: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const tx = smoothstep(gx - x0);
  const ty = smoothstep(gy - y0);
  const a = latticeNoise(x0, y0, seed);
  const b = latticeNoise(x0 + 1, y0, seed);
  const c = latticeNoise(x0, y0 + 1, seed);
  const d = latticeNoise(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

/** Legacy UI preview only. M0 foundation is not a full world generator. */
export function generateWorld(config: PreviewWorldConfig): PreviewWorld {
  const width = Math.max(32, Math.min(1024, Math.floor(config.width)));
  const height = Math.max(32, Math.min(1024, Math.floor(config.height)));
  const random = createRandom(config.seed);
  const seedX = Math.floor(random() * 0x7fffffff);
  const seedY = Math.floor(random() * 0x7fffffff);
  const elevation = new Float32Array(width * height);
  const scale = Math.max(width, height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / width - 0.5;
      const ny = y / height - 0.5;
      const edge = Math.max(0, 1 - Math.pow(Math.max(Math.abs(nx), Math.abs(ny)) * 1.72, 2));
      const broad = valueNoise(x + seedX, y + seedY, scale / 3, seedX);
      const medium = valueNoise(x + seedX, y + seedY, scale / 9, seedY);
      const detail = valueNoise(x + seedX, y + seedY, Math.max(1, scale / 32), seedX ^ seedY);
      const value = broad * 0.58 + medium * 0.29 + detail * 0.13;
      elevation[y * width + x] = Math.max(0, Math.min(1, (value - 0.38) * 1.85 * edge));
    }
  }

  return { config: { ...config, width, height }, elevation };
}

export type { PlanarGeography, PlateBoundaryType } from "./geography/tectonics";
export { generatePlanarGeography, runGeographySelfTests } from "./geography/tectonics";
