import { canonicalHash, canonicalStringify } from "./canonical";
import { createDefaultWorldConfig, normalizeWorldConfig } from "./config";
import { hash64Hex } from "./hash";
import { PlanarGeometry } from "./geometry";
import { createRandomStream, Pcg32 } from "./prng";
import { createStageCacheKey } from "./stage";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Foundation self-test failed: ${message}`);
}

/** Lightweight deterministic checks that can run in browser or Node test harnesses. */
export function runFoundationSelfTests(): { passed: number; names: string[] } {
  const names: string[] = [];
  const pcg = new Pcg32({ high: 0, low: 42 }, { high: 0, low: 54 });
  const expected = [0xa15c02b7, 0x7b47f409, 0xba1d3330, 0x83d2f293, 0xbfa4784b];
  for (const value of expected) assert(pcg.nextUint32() === value, "PCG-XSH-RR reference vector");
  names.push("PCG-XSH-RR reference vector");

  assert(hash64Hex("") === "cbf29ce484222325", "FNV-1a empty-string vector");
  assert(hash64Hex("a") === "af63dc4c8601ec8c", "FNV-1a UTF-8 vector");
  names.push("FNV-1a 64-bit reference vectors");

  const terrainA = createRandomStream("atlas", "terrain");
  const terrainB = createRandomStream("atlas", "terrain");
  const naming = createRandomStream("atlas", "naming");
  const first = terrainA.nextUint32();
  for (let index = 0; index < 100; index++) naming.nextUint32();
  const second = terrainB.nextUint32();
  assert(first === second, "independent stream isolation");
  names.push("independent random streams");

  assert(canonicalStringify({ z: 1, a: "e\u0301" }) === canonicalStringify({ a: "é", z: 1 }), "canonical key and Unicode normalization");
  let duplicateUnicodeKeyRejected = false;
  try {
    canonicalStringify({ "é": 1, "e\u0301": 2 });
  } catch {
    duplicateUnicodeKeyRejected = true;
  }
  assert(duplicateUnicodeKeyRejected, "normalized duplicate object keys are rejected");
  names.push("canonical serialization");

  const normalizedConfig = normalizeWorldConfig(createDefaultWorldConfig("FOUNDATION-TEST"));
  assert(normalizedConfig.geometry.width === 512 && normalizedConfig.geometry.height === 256, "default config normalization");
  names.push("world configuration validation");

  assert(canonicalHash({ a: 1, b: 2 }) === canonicalHash({ b: 2, a: 1 }), "canonical hash ordering");
  names.push("canonical artifact hash");

  const geometry = new PlanarGeometry(3, 2);
  assert(geometry.neighbours(0).length === 3, "planar corner adjacency");
  assert(geometry.neighbours(4).length === 5, "planar edge adjacency");
  assert(geometry.cellAt(-1, 0) === null, "non-wrapping boundary");
  names.push("planar geometry boundary and adjacency");

  const stage = { id: "terrain", algorithmVersion: "1", parameters: { scale: 2 }, inputArtifactHashes: ["b", "a"], seedStreamId: "terrain.noise" };
  const reordered = { ...stage, inputArtifactHashes: ["a", "b"] };
  assert(createStageCacheKey(stage) === createStageCacheKey(reordered), "stage cache key canonicalization");
  names.push("stage cache key");

  return { passed: names.length, names };
}
