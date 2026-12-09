export type PlanarGeometryConfig = {
  kind: "planar";
  width: number;
  height: number;
  aspectRatio: number;
  wrapX: boolean;
  wrapY: boolean;
};

export type WorldConfig = {
  schemaVersion: 1;
  seed: string;
  geometry: PlanarGeometryConfig;
  quality: {
    preset: "tiny" | "standard" | "detailed" | "ultra" | "custom";
    erosionIterations: number;
    climateIterations: number;
    maxSettlements: number;
  };
  terrain: {
    plateCount: number;
    landCoverage: number;
    islandFrequency: number;
    mountainIntensity: number;
    erosionStrength: number;
  };
  climate: {
    axialTilt: number;
    windMode: "zonal" | "trade-winds" | "custom";
    moistureTransport: number;
  };
  civilization: {
    settlementDensity: number;
    kingdomCount: number;
    roadDensity: number;
  };
  naming: {
    languageFamilyCount: number;
    nameStyle: "grounded" | "high-fantasy" | "harsh" | "custom";
  };
};

export type LegacyPreviewConfig = {
  seed: string;
  width: number;
  height: number;
  theme: "fantasy" | "dark-fantasy" | "cyberpunk";
};

export function normalizeWorldConfig(input: WorldConfig): WorldConfig {
  if (!input || input.schemaVersion !== 1) throw new Error(`Unsupported world config schema: ${input?.schemaVersion}`);
  if (typeof input.seed !== "string") throw new TypeError("World seed must be a string.");
  if (input.geometry?.kind !== "planar") throw new Error("Only planar geometry is supported by this engine version.");
  if (!input.quality || !input.terrain || !input.climate || !input.civilization || !input.naming) {
    throw new TypeError("World configuration is missing a required section.");
  }
  if (typeof input.geometry.wrapX !== "boolean" || typeof input.geometry.wrapY !== "boolean") {
    throw new TypeError("Geometry wrapX and wrapY must be booleans.");
  }
  const seed = input.seed.normalize("NFC");
  if (!seed.length || new TextEncoder().encode(seed).length > 256) {
    throw new RangeError("Seed must contain 1 to 256 UTF-8 bytes.");
  }
  const { width, height, aspectRatio } = input.geometry;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 32 || height < 32 || width > 2048 || height > 2048) {
    throw new RangeError("Planar dimensions must be integers between 32 and 2048.");
  }
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0 || Math.abs(width / height - aspectRatio) > 1 / Math.min(width, height)) {
    throw new RangeError("Geometry aspectRatio must match width / height.");
  }
  if (!["tiny", "standard", "detailed", "ultra", "custom"].includes(input.quality.preset)) throw new Error("Invalid quality preset.");
  if (!["zonal", "trade-winds", "custom"].includes(input.climate.windMode)) throw new Error("Invalid wind mode.");
  if (!["grounded", "high-fantasy", "harsh", "custom"].includes(input.naming.nameStyle)) throw new Error("Invalid naming style.");
  const unit = (value: number, name: string) => {
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError(`${name} must be between 0 and 1.`);
    return value;
  };
  const integer = (value: number, minimum: number, maximum: number, name: string) => {
    if (!Number.isInteger(value) || value < minimum || value > maximum) throw new RangeError(`${name} must be an integer from ${minimum} to ${maximum}.`);
    return value;
  };
  if (!Number.isFinite(input.climate.axialTilt) || input.climate.axialTilt < 0 || input.climate.axialTilt > 45) {
    throw new RangeError("Axial tilt must be between 0 and 45 degrees.");
  }
  return {
    ...input,
    seed,
    geometry: { ...input.geometry },
    quality: {
      ...input.quality,
      erosionIterations: integer(input.quality.erosionIterations, 0, 10000, "erosionIterations"),
      climateIterations: integer(input.quality.climateIterations, 0, 1000, "climateIterations"),
      maxSettlements: integer(input.quality.maxSettlements, 0, 100000, "maxSettlements"),
    },
    terrain: {
      ...input.terrain,
      plateCount: integer(input.terrain.plateCount, 2, 512, "plateCount"),
      landCoverage: unit(input.terrain.landCoverage, "landCoverage"),
      islandFrequency: unit(input.terrain.islandFrequency, "islandFrequency"),
      mountainIntensity: unit(input.terrain.mountainIntensity, "mountainIntensity"),
      erosionStrength: unit(input.terrain.erosionStrength, "erosionStrength"),
    },
    climate: {
      ...input.climate,
      moistureTransport: unit(input.climate.moistureTransport, "moistureTransport"),
    },
    civilization: {
      ...input.civilization,
      settlementDensity: unit(input.civilization.settlementDensity, "settlementDensity"),
      kingdomCount: integer(input.civilization.kingdomCount, 0, 10000, "kingdomCount"),
      roadDensity: unit(input.civilization.roadDensity, "roadDensity"),
    },
    naming: {
      ...input.naming,
      languageFamilyCount: integer(input.naming.languageFamilyCount, 0, 256, "languageFamilyCount"),
    },
  };
}

export function createDefaultWorldConfig(seed = "MYTHOS-ATLAS-001"): WorldConfig {
  return {
    schemaVersion: 1,
    seed,
    geometry: { kind: "planar", width: 512, height: 256, aspectRatio: 2, wrapX: false, wrapY: false },
    quality: { preset: "standard", erosionIterations: 24, climateIterations: 8, maxSettlements: 80 },
    terrain: { plateCount: 18, landCoverage: 0.36, islandFrequency: 0.35, mountainIntensity: 0.55, erosionStrength: 0.35 },
    climate: { axialTilt: 23.5, windMode: "zonal", moistureTransport: 0.6 },
    civilization: { settlementDensity: 0.45, kingdomCount: 8, roadDensity: 0.5 },
    naming: { languageFamilyCount: 5, nameStyle: "grounded" },
  };
}
