export type WorldConfig = {
  seed: string;
  width: number;
  height: number;
  theme: "fantasy" | "dark-fantasy" | "cyberpunk";
};

export type World = {
  config: WorldConfig;
  elevation: Float32Array;
};

/**
 * Small deterministic PRNG. The core deliberately avoids Math.random()
 * so a saved seed can reproduce a world on every supported platform.
 */
export function createRandom(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    state ^= seed.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }

  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

function hash2D(x: number, y: number, random: () => number): number {
  // Coordinates are sampled in a fixed traversal order. This helper is
  // intentionally local to generation, not shared mutable global state.
  return random();
}

function valueNoise(
  x: number,
  y: number,
  scale: number,
  random: () => number,
): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const tx = smoothstep(gx - x0);
  const ty = smoothstep(gy - y0);

  const lattice = (ix: number, iy: number) => {
    // Coordinate hashing makes samples independent of traversal order.
    let h = Math.imul(ix ^ 0x9e3779b9, 0x85ebca6b);
    h = Math.imul(h ^ iy, 0xc2b2ae35);
    h ^= h >>> 16;
    const n = (h >>> 0) / 4294967295;
    return n;
  };

  const a = lattice(x0, y0);
  const b = lattice(x0 + 1, y0);
  const c = lattice(x0, y0 + 1);
  const d = lattice(x0 + 1, y0 + 1);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  void random;
  return top + (bottom - top) * ty;
}

/** Generates a deterministic starter elevation field. */
export function generateWorld(config: WorldConfig): World {
  const width = Math.max(32, Math.min(1024, Math.floor(config.width)));
  const height = Math.max(32, Math.min(1024, Math.floor(config.height)));
  const random = createRandom(config.seed);
  const elevation = new Float32Array(width * height);

  // Randomized domain offsets ensure the seed changes the sampled world.
  const offsetX = random() * 10000;
  const offsetY = random() * 10000;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / width - 0.5;
      const ny = y / height - 0.5;
      const edgeFalloff = Math.max(0, 1 - Math.pow(Math.max(Math.abs(nx), Math.abs(ny)) * 1.72, 2));
      const broad = valueNoise(x + offsetX, y + offsetY, Math.max(width, height) / 3, random);
      const medium = valueNoise(x + offsetX, y + offsetY, Math.max(width, height) / 9, random);
      const detail = valueNoise(x + offsetX, y + offsetY, Math.max(width, height) /  thirtyTwo(), random);
      const heightValue = (broad * 0.58 + medium * 0.29 + detail * 0.13);
      elevation[y * width + x] = Math.max(0, Math.min(1, (heightValue - 0.38) * 1.85 * edgeFalloff));
    }
  }

  return {
    config: { ...config, width, height },
    elevation,
  };
}

function thirtyTwo(): number {
  return 32;
}
