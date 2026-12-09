/** Versioned 64-bit FNV-1a hashing used for canonical identifiers and seed derivation. */
export const HASH_ALGORITHM_VERSION = "fnv1a-64-utf8-v1";
const MASK_64 = (1n << 64n) - 1n;
const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;

export function hash64Bytes(bytes: Uint8Array, initial = FNV_OFFSET): bigint {
  let hash = initial & MASK_64;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & MASK_64;
  }
  return hash;
}

export function hash64String(value: string): bigint {
  const normalized = value.normalize("NFC");
  return hash64Bytes(new TextEncoder().encode(normalized));
}

export function hash64Hex(value: string): string {
  return hash64String(value).toString(16).padStart(16, "0");
}

export function deriveSeed(rootSeed: string, streamId: string): { state: bigint; sequence: bigint } {
  const root = rootSeed.normalize("NFC");
  const stream = streamId.normalize("NFC");
  return {
    state: hash64String(`mythos-atlas|seed|v1|${root}|${stream}`),
    sequence: hash64String(`mythos-atlas|sequence|v1|${stream}|${root}`),
  };
}
