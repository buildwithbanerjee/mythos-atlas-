# Mythos Atlas Algorithm Specification

**Document ID:** MA-ALG-001  
**Version:** 1.0.0  
**Status:** Approved design baseline; implementation pending  
**Date:** 2026-12-09  
**License:** Apache-2.0

> Every seed tells a different story.

This document defines the algorithmic contract for Mythos Atlas. It is a design specification, not a claim that the described systems have already been implemented. The first release targets planar worlds. Spherical worlds are a planned geometry implementation that must fit the same domain contracts.

## 1. Product and engineering invariants

1. **No AI or remote generation.** No LLMs, machine-learning models, AI APIs, cloud generation, telemetry dependency, or server-side generation.
2. **Offline operation.** Once application assets are installed, generation, editing, saving, importing, and rendering work without a network connection.
3. **Determinism.** Given the same canonical seed, normalized configuration, engine version, algorithm versions, and geometry implementation, generation produces the same canonical world data.
4. **Portable core.** The core package has no dependency on browser, DOM, filesystem, native platform, UI framework, or network APIs.
5. **Shared engine.** Web/PWA, Android, Windows, Linux, and optional CLI shells call the same core implementation.
6. **User ownership.** Projects can be exported, moved, reopened, edited, and rendered without an account.
7. **Explicit versioning.** Algorithms, configuration schemas, project formats, and deterministic output rules are versioned.
8. **Progressive operation.** Expensive stages support progress reporting, cancellation, bounded memory use, and quality settings.
9. **No silent destructive regeneration.** Regenerating a stage must preserve user-authored overrides or clearly identify the affected overrides before replacement.
10. **Apache-2.0 compatibility.** Dependencies and bundled assets must be license-reviewed before adoption.

## 2. System architecture

The engine is a deterministic directed acyclic graph (DAG) of generation stages. Each stage receives immutable inputs, a stage-specific random stream, normalized parameters, and an algorithm version. It emits an immutable result plus diagnostics.

```text
Project configuration + seed
             |
      Canonicalization
             |
   Seed derivation / RNG streams
             |
       Geometry adapter
             |
  +----------+-----------+
  |                      |
Plate + landmass      Base fields
  |                      |
Elevation + terrain refinement
             |
       Hydrology
             |
      Climate fields
             |
       Biomes/ecology
             |
  Resources + suitability
             |
 Settlements + civilizations
             |
 Borders + routes + names
             |
       World model
             |
   Renderer / editor / export
```

The DAG is the default dependency order. A stage may be rerun only when its inputs and dependency versions are unchanged or when the user explicitly requests an upstream recomputation.

### 2.1 Package boundaries

- `packages/core`: PRNG, canonicalization, geometry contracts, generation DAG, raster algorithms, vector domain model, deterministic utilities.
- `packages/renderer`: Canvas raster rendering, SVG vector rendering, style profiles, export rendering. No generation decisions.
- `packages/shared`: project schemas, validation, migrations, shared enums and serialization helpers.
- `packages/editor`: editing operations, overrides, selection and undo/redo domain logic.
- `apps/web`: browser/PWA interface and worker orchestration.
- `apps/android`: Android shell and platform integration.
- `apps/desktop`: Windows/Linux shell and platform integration.
- `apps/cli`: optional batch generation and validation interface.

The core must expose progress and cancellation through injected interfaces or callbacks. It must not create workers, threads, files, or UI elements itself.

## 3. Canonical deterministic execution

### 3.1 Canonical seed

A seed is a UTF-8 string or unsigned 64-bit integer. Strings are normalized to Unicode NFC, encoded as UTF-8, and hashed with the engine's bundled, versioned 64-bit hash implementation. Whitespace is significant; the engine must not silently trim or case-fold a seed.

The hash implementation and seed derivation procedure are part of the engine compatibility contract. Do not use platform hash functions, JavaScript's `Math.random()`, object iteration order, current time, or environment-specific entropy during generation.

### 3.2 Random number generator

Use **PCG-XSH-RR 64/32** as the specified generator. Implement the 64-bit state as two unsigned 32-bit words for platforms where native 64-bit integer arithmetic is unavailable or too slow. A small reference implementation with exact test vectors is required before other generation work depends on it.

Each subsystem receives an independent stream. Stream identifiers are stable strings, for example:

- `terrain.plates`
- `terrain.noise`
- `terrain.erosion`
- `hydrology.lakes`
- `climate.wind`
- `civilization.resources`
- `civilization.settlements`
- `civilization.kingdoms`
- `naming.language-family-0`
- `cartography.decorations`

Derive each stream seed from the root seed, stream identifier, and stream-derivation version. A subsystem must never consume another subsystem's stream. Adding one random draw to naming must not change terrain or settlement placement.

Use unbiased bounded-integer sampling (rejection sampling), not a simple modulo operation. Define deterministic tie-breaking for every algorithm that can encounter equal scores.

### 3.3 Numeric determinism

- Use explicit numeric ranges and quantization at stage boundaries.
- Use a documented fixed-point representation for values that affect topology or discrete decisions, initially signed 32-bit fixed-point with a documented scale where practical.
- Raster elevation, temperature, precipitation, and moisture may use Float32 working buffers, but quantize before classification, thresholding, ordering, and serialization.
- Avoid relying on unspecified object-key ordering. Sort by stable IDs before reductions or serialization.
- Use stable iteration order (row-major raster traversal unless an algorithm specifies otherwise).
- Do not use platform-dependent transcendental functions in topology-changing decisions unless their results are quantized and covered by cross-runtime tests.
- Record engine version, algorithm versions, numeric profile, and geometry implementation in each project.

A same-version reproducibility guarantee applies to canonical world data. Pixel-identical rendering across different graphics stacks is a separate, best-effort guarantee; exported vector geometry and serialized map data remain canonical.

## 4. World geometry and data model

### 4.1 Geometry interface

The first geometry adapter is `PlanarGeometry`. A future `SphericalGeometry` must implement the same domain-level operations:

- coordinate validation and normalization;
- cell adjacency and neighbour enumeration;
- distance and bearing;
- area weighting;
- latitude or equivalent climate coordinate;
- boundary-edge handling;
- path cost and route-neighbour access.

Generation algorithms must request these operations through the adapter rather than assuming that every world is a rectangular plane. The first implementation may use planar-specific optimized raster routines behind the adapter.

### 4.2 Planar coordinate convention

- World coordinates are normalized to `[0, 1] × [0, 1]`.
- Raster origin is top-left; x increases eastward and y increases southward.
- Raster storage is row-major: `index = y * width + x`.
- Cell centres are used for sampling continuous fields.
- The initial planar world has configurable aspect ratio, default 2:1.
- The initial map is not wrapped horizontally or vertically. Optional wrap modes must be explicit configuration and must be applied consistently to every stage.

### 4.3 Raster layers

A raster layer contains `width`, `height`, `dataType`, `scale`, `noData`, `values`, and `semanticVersion`. Initial layers include:

- plate ID;
- elevation;
- land/ocean mask;
- slope;
- erosion/deposition;
- flow direction;
- flow accumulation;
- temperature;
- precipitation;
- moisture;
- biome ID;
- soil/fertility;
- resource suitability;
- movement cost.

Raster buffers are internal implementation data. Project serialization may store them as compressed binary assets referenced by the JSON manifest.

### 4.4 Vector entities

All vectors have stable IDs and geometry in normalized world coordinates. Initial entity types:

- coastlines and lake shorelines;
- river centre-lines and river metadata;
- watershed boundaries (optional display layer);
- biome or ecological regions (optional derived polygons);
- settlements and points of interest;
- kingdoms and political regions;
- roads and trade routes;
- labels, annotations, and user-created features.

Do not duplicate a large raster as millions of vector features. Vectorization is reserved for geometry that users need to inspect, edit, label, or export as paths.

## 5. Generation configuration

All configuration must be validated and normalized before generation. Unknown fields are rejected in strict mode and preserved in migration-aware import mode.

Initial configuration shape:

```ts
type WorldConfig = {
  schemaVersion: 1;
  seed: string;
  geometry: {
    kind: "planar";
    width: number;
    height: number;
    aspectRatio: number;
    wrapX: boolean;
    wrapY: boolean;
  };
  quality: {
    preset: "tiny" | "standard" | "detailed" | "ultra" | "custom";
    erosionIterations: number;
    climateIterations: number;
    maxSettlements: number;
  };
  terrain: {
    plateCount: number;
    landCoverage: number;       // normalized 0..1 target
    islandFrequency: number;    // normalized 0..1
    mountainIntensity: number;  // normalized 0..1
    erosionStrength: number;   // normalized 0..1
  };
  climate: {
    axialTilt: number;          // degrees, bounded
    windMode: "zonal" | "trade-winds" | "custom";
    moistureTransport: number;  // normalized 0..1
  };
  civilization: {
    settlementDensity: number;  // normalized 0..1
    kingdomCount: number;
    roadDensity: number;        // normalized 0..1
  };
  naming: {
    languageFamilyCount: number;
    nameStyle: "grounded" | "high-fantasy" | "harsh" | "custom";
  };
};
```

Exact numeric bounds and defaults belong in a single versioned schema module, not scattered UI controls. Presets are named parameter bundles; they must expand to explicit normalized values before generation and be saved in the project.

## 6. Stage specifications

### 6.1 Plate layout and tectonic approximation

**Purpose:** provide large-scale geographic structure without attempting a full geophysical simulation.

**Inputs:** planar geometry, plate count, root seed stream `terrain.plates`, land coverage and plate-shape controls.

**Algorithm:**

1. Generate plate seed points using deterministic blue-noise/Poisson-disc sampling where feasible. Enforce a minimum separation; use a deterministic fallback if the requested count cannot be placed.
2. Construct a Voronoi partition over the planar domain.
3. Assign each plate a stable ID, type tendency (oceanic/continental), movement vector, and density/elevation bias.
4. For every neighbouring plate pair, calculate the relative movement vector along their shared boundary normal.
5. Classify approximate convergence, divergence, or transform motion from the signed normal and tangential components.
6. Produce a boundary influence field with a finite falloff distance. Convergence contributes mountain uplift; divergence contributes rift or basin influence; transform motion contributes fracture/valley tendency.
7. Blend plate effects into a base elevation field. Do not create hard visible plate seams.

**Boundary rules:** ties use lower stable plate ID; degenerate or nearly coincident seed points are rejected deterministically; plate count is clamped to valid geometry capacity.

**Complexity:** Voronoi construction is expected (O(P log P)) for a suitable implementation, where P is plate count. Rasterizing plate IDs and boundary influence is (O(N)), where N is cell count.

**Output:** plate-ID raster, plate metadata, boundary graph, uplift/rift influence fields.

**Important limitation:** this is a physically inspired artistic approximation, not a geophysics solver. Parameters should be tuned for coherent maps, not scientific prediction.

### 6.2 Continental masks and elevation field

**Purpose:** create connected continents, islands, shelves, basins, and varied elevation.

**Algorithm:**

1. Generate low-frequency gradient noise using a bundled deterministic implementation (initially OpenSimplex2 or a documented simplex variant; license and implementation provenance must be reviewed).
2. Apply domain warping using separately seeded low-frequency fields.
3. Combine warped noise with a configurable continentality field and plate elevation bias.
4. Select land using a deterministic quantile threshold targeting the requested land coverage. Quantile ties are resolved by raster index.
5. Build an elevation field using multiple octaves with fixed persistence and lacunarity parameters.
6. Apply ridged multifractal contribution near convergent boundaries to form mountain belts.
7. Apply a continental shelf falloff near coastlines and clamp elevation to the documented world range.
8. Produce a binary land/ocean mask from the final sea-level threshold.

**Rules:** land coverage is a target, not a promise when constraints conflict. Small isolated components may be retained as islands. Optional minimum-island filtering must be configurable and must not delete user-pinned features.

**Complexity:** (O(N cdot K)), where K is the number of noise octaves; K is bounded and small.

**Output:** elevation raster, land/ocean mask, coast-distance field, initial coastline geometry.

### 6.3 Terrain refinement and erosion

**Purpose:** shape believable slopes, valleys, ridges, and depositional areas.

**Hydraulic erosion approximation:**

- Use a deterministic droplet or grid-flux method. The first implementation should choose one method and freeze its version; do not mix methods within a project version.
- For a low-memory baseline, use a grid-flux formulation with double-buffered water/sediment buffers.
- Rainfall input, capacity, erosion rate, deposition rate, evaporation, and iteration count are bounded configuration parameters.
- Process cells in stable row-major order. Where updates would otherwise be order-dependent, accumulate into a second buffer and apply simultaneously.
- Clamp sediment and elevation to valid ranges and record mass-balance diagnostics.

**Thermal erosion:**

- Compute neighbour height differences.
- Transfer material from slopes exceeding a talus threshold.
- Use double buffering to avoid traversal-order bias.
- Respect land/ocean boundaries and preserve a minimum coastline buffer.

**Edge cases:** closed basins, flat plateaus, one-cell islands, map edges, and no-land worlds must not produce NaN or infinite values. If erosion is disabled, the stage emits a pass-through result with the correct version metadata.

**Complexity:** (O(I cdot N cdot Q)), where I is iteration count and Q is the fixed neighbour count (4 or 8).

**Output:** refined elevation, slope, erosion/deposition fields, mass-balance diagnostics.

### 6.4 Hydrology and drainage

**Purpose:** derive coherent rivers and lakes from terrain.

**Algorithm:**

1. Identify ocean cells and valid outlets.
2. Run Priority-Flood from all valid outlets to fill or mark depressions. Store filled elevation and depression depth. If no ocean exists, use a deterministic lowest-cell outlet or mark a closed-basin world according to configuration.
3. Calculate D8 flow direction using the steepest downslope neighbour on filled elevation. Equal slopes use a fixed clockwise neighbour order and stable cell index.
4. For flat areas, use the Priority-Flood visitation order or a secondary flat-resolution rank to route flow toward an outlet and prevent cycles.
5. Accumulate contributing area using a topological order from upstream to downstream.
6. Convert cells exceeding a configurable contributing-area threshold into river channels. Threshold may vary with rainfall and map scale.
7. Compute Strahler stream order from upstream tributaries.
8. Extract connected channel cells into vector polylines; simplify geometry with a tolerance expressed in world units, while preserving confluences, endpoints, and pinned edits.
9. Detect retained depressions/basins as lakes. Store lake level, area, depth estimate, and outlet relationship.

**No-cycle invariant:** every routed land cell must either reach an outlet, enter a documented closed basin, or be marked unresolved with a diagnostic. Flow accumulation must never loop indefinitely.

**Complexity:** Priority-Flood (O(N log N)) with a binary heap; flow direction (O(N)); accumulation (O(N)) after ordering; vector extraction (O(N)).

**Output:** filled elevation, flow direction, accumulation, stream order, lake polygons, river polylines, watershed metadata.

### 6.5 Climate fields

**Purpose:** estimate temperature, wind-driven moisture, and precipitation using a stable, controllable approximation.

**Temperature:**

- Compute normalized latitude from geometry adapter.
- Apply latitude-dependent solar input using a bounded axial-tilt approximation.
- Apply elevation lapse-rate cooling.
- Apply ocean moderation based on distance to coast.
- Apply deterministic seasonal or annual-mean profile depending on selected climate mode.
- Quantize before biome classification.

**Moisture transport:**

1. Initialize moisture from ocean cells and configured evaporation.
2. Define prevailing wind vectors from wind mode and latitude bands.
3. Advect moisture across the raster in a stable sequence.
4. Reduce moisture as precipitation is deposited.
5. Increase or redistribute precipitation with orographic uplift on windward slopes.
6. Reduce downwind moisture to create rain shadows.
7. Iterate a bounded number of passes and clamp moisture/precipitation to documented ranges.

This is a cellular atmospheric approximation, not a full fluid-dynamics model. Wind fields are deterministic and may be customized in advanced mode.

**Edge cases:** polar rows, all-ocean/all-land worlds, no prevailing wind, extreme elevation, and zero moisture source. Avoid division by zero in distance normalization.

**Complexity:** (O(T cdot N)), where T is the configured number of climate passes.

**Output:** temperature, precipitation, moisture, wind-direction fields, climate diagnostics.

### 6.6 Biomes and ecological suitability

**Purpose:** classify climate and terrain into coherent ecological regions.

Use a versioned lookup table based on temperature, precipitation, elevation, and optional soil moisture. Initial classes include tropical rainforest, tropical seasonal forest, savanna, desert, semi-arid steppe, temperate forest, temperate grassland, boreal forest, tundra, alpine, and wetlands.

Classification uses quantized climate values and explicit inclusive/exclusive threshold rules. Optional smoothing may use a small deterministic majority filter, but must preserve coastlines, lakes, and high-altitude alpine zones.

Produce separate fields for biome identity and continuous suitability (fertility, forest density, travel difficulty). Do not encode all ecological meaning in a single biome enum.

**Complexity:** (O(N)) plus optional fixed-kernel smoothing (O(N)).

**Output:** biome raster, fertility/soil suitability, forest density, ecological region metadata.

### 6.7 Resources and settlement suitability

**Purpose:** place settlements where geography supports them.

Generate resource deposits from biome, geology/plate influence, hydrology, and deterministic regional clustering. Resource generation must be configurable and must not imply real-world geological accuracy.

For each candidate cell, compute a normalized suitability score:

[
S = w_f F + w_w W + w_r R + w_c C + w_a A - w_s D - w_h H
]

Where F is fertility, W freshwater access, R resource value, C climate suitability, A accessibility, D slope/difficulty, and H hazard exposure. Weights are normalized and saved in configuration. Candidate cells below a minimum score are rejected.

Apply minimum-distance constraints and settlement hierarchy rules. Ports require coast access; river towns require proximity to navigable water; mountain strongholds may prefer defensive terrain; villages need a local resource/fertility threshold. A deterministic weighted sampling without replacement selects among suitable candidates.

**Complexity:** (O(N)) for suitability plus (O(C log C)) for candidate ranking, where C is candidate count. Spatial minimum-distance checks should use a grid index to avoid quadratic behaviour.

**Output:** resource points/regions, suitability raster, settlement candidates and selected settlement entities.

### 6.8 Kingdoms and political territories

**Purpose:** grow plausible territories from capitals and major settlements.

1. Select capital candidates from high-suitability, well-connected settlements, enforcing minimum separation.
2. Assign each capital a stable kingdom ID and metadata.
3. Run multi-source Dijkstra expansion over traversable raster cells or a coarser navigation graph.
4. Edge cost combines distance, slope, biome movement penalty, river crossing penalty, mountain barrier, and configured political resistance.
5. Use stable priority-queue ordering: total cost, source kingdom ID, then cell index.
6. Convert ownership raster into territory boundaries. Smooth only within a bounded tolerance and preserve coastlines, rivers where configured, and user-pinned borders.
7. Optionally attach peripheral settlements as enclaves or independent city-states using explicit rules.

Weighted Voronoi may be used as a fast preview or initial partition, but final territories should use cost-distance expansion to account for geography.

**Complexity:** multi-source Dijkstra (O((V+E)log V)); for a fixed-degree grid this is approximately (O(N log N)). A coarse navigation graph may be used for lower quality tiers.

**Output:** ownership raster, kingdom entities, capital references, border polylines, contested/neutral regions.

### 6.9 Roads and trade routes

**Purpose:** connect settlements with plausible, inexpensive routes.

Use A* on a navigation graph derived from terrain. The edge cost includes horizontal distance, slope, biome, water crossing, hazard, and infrastructure discounts. The heuristic must be admissible: straight-line planar distance multiplied by the minimum possible movement cost. For spherical geometry, use geodesic distance.

Build a settlement connection graph using a deterministic candidate strategy (for example, nearest neighbours plus capital-to-major-city links). Avoid routing every settlement pair. Route high-priority connections first, then apply discounts for existing roads and bridges. Rivers may require bridge/ferry nodes or explicit crossing penalties.

**Complexity:** one A* route is (O((V+E)log V)) worst case; actual explored nodes depend on heuristic quality. Limit candidate route count and expose it in advanced settings.

**Output:** road polylines, bridge/ferry crossing metadata, route cost and connectivity diagnostics.

### 6.10 Language and naming

**Purpose:** create pronounceable, culturally related names without external language models.

Each language profile contains phoneme inventories, syllable templates, transition weights, word-length distributions, stress rules, and optional morpheme dictionaries. Generate syllables from weighted templates such as CV, CVC, VC, and CVCC. Reject invalid consonant/vowel transitions, apply deterministic phonotactic rules, and optionally compose stems with prefixes/suffixes.

Language families are assigned to civilization or geographic regions. Related languages share configurable sound shifts and morphemes. Names are generated from entity type and language profile, then checked for collisions within a configurable scope. Collision resolution uses deterministic suffix or alternate-template selection, never unbounded retries.

All generated names store their language-profile ID and generation provenance. User-renamed entities are marked as overrides and are never silently overwritten.

**Complexity:** approximately (O(M cdot L)), where M is number of names and L is bounded attempts/characters per name.

**Output:** language profiles, names, transliteration/phonetic metadata, provenance.

### 6.11 Cartographic rendering

Rendering is downstream of the world model and must not modify it.

- Canvas renders large raster fields: hypsometric tint, hillshade, biome color, climate overlays, texture.
- SVG renders coastlines, rivers, roads, borders, symbols, labels, compass, scale, and decorative frames.
- Fantasy, Dark Fantasy, and Cyberpunk are style profiles that change colors, line treatments, typography, symbol sets, and decoration only.
- Switching style must not change seed, terrain, geography, names, or political ownership.
- All essential fonts, symbols, and textures must be bundled or procedurally drawn. No remote font or image dependency.
- Rendering must support layer visibility, export scaling, and a reduced-motion/low-effects mode.

Hillshade is a visual derivative and must not be used as source elevation for simulation.

## 7. Beginner and advanced generation modes

Both modes call the same pipeline.

**Beginner mode** exposes seed, map size, visual theme, and a small set of world character presets. Presets expand into explicit configuration values.

**Advanced mode** exposes subsystem parameters with validation, range descriptions, and dependency warnings. It may allow individual stage regeneration, but must show which downstream stages become stale.

A stage regeneration request includes:
- target stage;
- whether downstream dependent stages should be invalidated or recomputed;
- preservation policy for user overrides;
- replacement preview where user edits may be affected.

The UI must not imply that changing a rendering theme regenerates geography.

## 8. Stage cache, invalidation, and user edits

Each stage output receives a deterministic cache key:

`hash(stageId, algorithmVersion, normalizedParameters, inputArtifactHashes, stageSeed)`

A stage may be reused only if every key component matches. Changing climate parameters invalidates climate and downstream biome/suitability/civilization stages, but not terrain or hydrology. Changing a theme invalidates rendering only.

User edits are stored as an override layer separate from generated baseline data. Overrides include stable entity ID, operation, value, and source revision. Regeneration must either reapply compatible overrides or report conflicts. Never silently drop an override.

## 9. Portable project format

The project is a JSON manifest plus optional binary assets.

Example manifest:

```json
{
  "format": "mythos-atlas-world",
  "formatVersion": 1,
  "engineVersion": "1.0.0",
  "algorithmVersions": {
    "rng": "pcg-xsh-rr-1",
    "terrain": "terrain-1",
    "hydrology": "hydrology-1",
    "climate": "climate-1",
    "civilization": "civilization-1",
    "naming": "naming-1"
  },
  "seed": "MYTHOS-2049",
  "geometry": {
    "kind": "planar",
    "width": 512,
    "height": 256,
    "aspectRatio": 2,
    "wrapX": false,
    "wrapY": false
  },
  "configuration": {},
  "artifacts": {
    "elevation": "assets/elevation.bin",
    "biome": "assets/biome.bin"
  },
  "entities": {
    "rivers": [],
    "lakes": [],
    "settlements": [],
    "kingdoms": [],
    "roads": []
  },
  "overrides": []
}
```

This is illustrative; production schemas must define every field, enum, unit, range, and migration rule. Binary assets must declare encoding, dimensions, byte order, compression, checksum, and no-data semantics. Import must validate paths and reject path traversal, oversized assets, malformed lengths, unsupported versions, and invalid references.

## 10. Performance and memory strategy

Initial grid sizes are targets, not promises:

| Preset | Raster dimensions | Intended use |
|---|---:|---|
| Tiny | 256 × 256 | quick preview / constrained devices |
| Standard | 512 × 512 | default maps |
| Detailed | 1024 × 1024 | higher detail |
| Ultra | 2048 × 2048 | capable devices / export |

- Process large rasters in tiles where dependencies permit.
- Keep only required stage buffers; release intermediates after their last consumer.
- Use typed arrays and reusable work buffers.
- Prefer lower-resolution simulation with vector-aware upscaling for preview.
- Run long jobs away from the UI thread using platform orchestration.
- Support cancellation at deterministic stage/iteration boundaries.
- Emit progress by stage and bounded work units.
- Avoid unbounded candidate lists, route pair generation, or erosion loops.
- Do not assume that Ultra is viable on low-memory mobile devices; capability detection should select a safe default and allow the user to override it with a warning.

For N raster cells, most local raster passes should be (O(N)); multi-octave noise is (O(KN)); Priority-Flood and graph searches are typically (O(N log N)). Memory is (O(N)) per active raster layer. The implementation must publish measured peak memory and runtime by device class before claiming support targets.

## 11. Error handling and diagnostics

Generation errors must be structured and actionable. Initial error categories:

- invalid configuration;
- unsupported geometry;
- seed/configuration incompatibility;
- memory budget exceeded;
- cancelled by user;
- invalid intermediate raster;
- unresolved drainage;
- disconnected settlement network;
- serialization/import failure;
- unsupported project or algorithm version.

Diagnostics include stage ID, algorithm version, seed stream ID (never secret), counts, timings, warnings, and invariant failures. Diagnostics must not include user-identifying data or require telemetry upload.

## 12. Verification and test plan

Every algorithm stage requires:
1. unit tests for local rules and boundary cases;
2. deterministic golden tests using fixed seeds and normalized configurations;
3. invariant/property tests;
4. cross-runtime tests for browser JavaScript and Node-compatible execution;
5. performance and memory benchmarks at each supported resolution.

### Required test cases

| Subsystem | Test | Expected invariant |
|---|---|---|
| RNG | Published PCG test vectors | Exact 32-bit outputs |
| RNG streams | Add draws to naming stream | Terrain output unchanged |
| Seed | Same seed/config/version twice | Same canonical artifact hashes |
| Canonicalization | Equivalent normalized config | Same config hash |
| Plates | Duplicate/near-duplicate seed points | Deterministic rejection/fallback |
| Terrain | All-ocean and all-land edge cases | No NaN; valid masks |
| Terrain | Erosion disabled | Exact pass-through elevation |
| Erosion | Closed basin | Bounded values; mass diagnostics |
| Hydrology | Flat plateau | No flow cycles |
| Hydrology | Single outlet | All routed cells terminate at outlet or documented basin |
| Hydrology | No ocean | Deterministic closed-basin/outlet policy |
| Climate | Polar rows and zero moisture | Finite, bounded fields |
| Biomes | Values exactly on thresholds | Documented class assignment |
| Settlements | No suitable cells | Valid empty result plus warning |
| Kingdoms | Equal expansion cost | Stable kingdom-ID tie-break |
| Roads | Disconnected terrain | Explicit unreachable result |
| Naming | Collision stress test | Bounded attempts and unique scoped names |
| Renderer | Change theme | World artifact hashes unchanged |
| Overrides | Regenerate upstream stage | Preserve or report every affected override |
| Serialization | Export then import | Canonical project equivalence |
| Compatibility | Load older supported project | Deterministic migration result |
| Cancellation | Cancel at stage boundary | No partially committed project |

Golden tests must store compact canonical outputs or hashes plus diagnostic snapshots. Do not rely only on rendered PNG comparisons.

## 13. Spherical-world extension contract

Spherical support is a later milestone, not part of the first planar release. The geometry interface must make it possible without forcing a rewrite of domain entities.

Candidate implementation: cube-sphere or geodesic grid to avoid singular polar behaviour. A spherical implementation must define cell adjacency across face boundaries, geodesic distances, cell areas, latitude, wind transport, drainage across face seams, and map projection.

Do not implement spherical climate or hydrology by wrapping a planar rectangular raster and treating the left/right edges as adjacent. That would create projection artefacts and invalid polar behaviour.

## 14. Implementation milestones and exit criteria

**M0 - Deterministic foundation**
- Canonical config and seed hashing.
- PCG-XSH-RR reference and optimized implementation.
- Stable IDs, stage artifact hashing, cancellation/progress contracts.
- Geometry interface and planar coordinate adapter.
- Exit: RNG vectors pass; cross-runtime golden tests pass.

**M1 - Planar physical geography**
- Plate layout, continental masks, elevation, mountain belts.
- Hydraulic/thermal refinement.
- Exit: land coverage, elevation bounds, coast and erosion invariants pass.

**M2 - Hydrology and climate**
- Priority-Flood, D8, accumulation, lakes/rivers.
- Temperature, moisture, precipitation, biomes.
- Exit: no flow cycles; climate fields finite and bounded; test maps are coherent.

**M3 - Civilizations**
- Resources, suitability, settlements, kingdoms, roads.
- Exit: deterministic placement, stable territories, route diagnostics pass.

**M4 - Names and cartography**
- Language families, procedural names, three style profiles, layered rendering.
- Exit: theme changes do not alter world data; names are deterministic and collision-safe.

**M5 - Project editing and portability**
- Versioned manifest, binary raster assets, migrations, override layer.
- Exit: export/import round trip preserves canonical data and edits.

**M6 - Platform shells and release hardening**
- PWA first; Android and desktop shells after core validation.
- Exit: offline smoke tests, platform packaging, memory/runtime benchmarks, accessibility and license review.

No milestone is complete merely because a map appears on screen. Its exit criteria and automated tests must pass.

## 15. Open implementation choices to resolve during M0

These are deliberately implementation-level choices, not product-direction blockers:

1. Select and license-review the exact OpenSimplex/simplex noise implementation, or implement a documented gradient-noise variant in-house.
2. Benchmark grid-flux hydraulic erosion against a droplet implementation on low-memory Android-class hardware before freezing the terrain algorithm version.
3. Select a robust planar Voronoi implementation with deterministic degeneracy handling.
4. Define exact fixed-point scales, quantization points, and overflow bounds.
5. Define binary raster asset compression and checksum format.
6. Establish measured memory budgets for Tiny through Ultra presets.

Any change to a frozen algorithm after release requires a new algorithm version. The same project must retain its recorded version metadata so users can distinguish reproducibility from intentional regeneration under a newer engine.

---

**End of specification.**  
This document defines the design baseline. It does not imply that the listed algorithms, platform shells, or quality targets are implemented or tested.
