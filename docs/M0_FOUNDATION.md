# M0: Deterministic Foundation

**Milestone:** M0  
**Status:** Foundation implementation and an executable self-test harness are committed; CI execution is pending.

M0 establishes the contracts that later generation stages must use. It intentionally does not implement tectonics, final terrain, climate, rivers, or civilizations.

## Implemented modules

| Module | Responsibility |
|---|---|
| `foundation/hash.ts` | NFC-normalized UTF-8 FNV-1a 64-bit hashing and domain-separated stream derivation |
| `foundation/prng.ts` | PCG-XSH-RR 64/32 with two-word 64-bit state; no BigInt work in the random-draw hot path |
| `foundation/canonical.ts` | Stable JSON serialization, canonical hashes, normalized unit quantization |
| `foundation/config.ts` | Version-1 planar configuration, defaults, validation and normalization |
| `foundation/geometry.ts` | Planar geometry adapter, row-major indexing, adjacency, distance and latitude |
| `foundation/stage.ts` | Stable stage cache keys and deterministic entity IDs |
| `foundation/self-test.ts` | Lightweight self-tests callable from a browser or Node-compatible test harness |

The old preview terrain function remains available for the current UI, but it is explicitly marked as a temporary preview. It is not the approved terrain-generation algorithm.

## PCG reference vector

The implementation is checked against the standard PCG-XSH-RR 64/32 reference initialization:

- Initial state: `42`
- Initial sequence: `54`
- Expected first five outputs (hex): `a15c02b7`, `7b47f409`, `ba1d3330`, `83d2f293`, `bfa4784b`

The self-test also checks FNV-1a vectors, stream isolation, canonical serialization (including Unicode key collisions), canonical hashes, configuration normalization, planar edge adjacency, and stage-cache key ordering.

Run the suite with `npm run test:core`. It compiles the dependency-free core to a temporary CommonJS test directory and executes the exported self-test function with Node.

## Public API sketch

```ts
import {
  createDefaultWorldConfig,
  normalizeWorldConfig,
  createRandomStream,
  PlanarGeometry,
  runFoundationSelfTests,
} from "@mythos-atlas/core";

const config = normalizeWorldConfig(createDefaultWorldConfig("MY-WORLD"));
const terrainRandom = createRandomStream(config.seed, "terrain.noise");
const geometry = new PlanarGeometry(
  config.geometry.width,
  config.geometry.height,
  config.geometry.wrapX,
  config.geometry.wrapY,
);

const firstRandomValue = terrainRandom.nextFloat();
const checks = runFoundationSelfTests();
```

## Determinism boundaries

- Seed strings are NFC-normalized and limited to 256 UTF-8 bytes.
- Stream IDs are explicit and independently derived from the root seed.
- PCG state arithmetic uses unsigned 32-bit word operations.
- Canonical JSON sorts object keys, normalizes strings, converts negative zero to zero, and rejects non-finite numbers.
- Stage cache keys sort input artifact hashes.
- Planar cells use row-major indexing and deterministic neighbour order.
- Rendering is not part of canonical world-data determinism.

## Not yet complete

M0 should not be marked complete until:
1. TypeScript typecheck and web production build pass in CI.
2. The self-test function is executed by an automated test job.
3. Cross-runtime tests compare canonical outputs in browser and Node-compatible environments.
4. Seed/hash vectors and configuration validation receive additional boundary tests.
5. Memory/runtime baselines are recorded for the supported low-memory mobile target.

No production release should claim cross-platform reproducibility until these checks run successfully.
