import { canonicalHash, type JsonValue } from "./canonical";

export type StageDescriptor = {
  id: string;
  algorithmVersion: string;
  parameters: JsonValue;
  inputArtifactHashes: string[];
  seedStreamId: string;
};

export function createStageCacheKey(stage: StageDescriptor): string {
  if (!stage.id || !stage.algorithmVersion || !stage.seedStreamId) {
    throw new Error("Stage ID, algorithm version, and seed stream ID are required.");
  }
  return canonicalHash({
    stageId: stage.id,
    algorithmVersion: stage.algorithmVersion,
    parameters: stage.parameters,
    inputArtifactHashes: [...stage.inputArtifactHashes].sort(),
    seedStreamId: stage.seedStreamId,
  });
}

export function createStableId(namespace: string, canonicalIdentity: string): string {
  if (!namespace || !canonicalIdentity) throw new Error("Stable IDs require a namespace and identity.");
  return `${namespace}_${canonicalHash({ namespace, identity: canonicalIdentity })}`;
}
