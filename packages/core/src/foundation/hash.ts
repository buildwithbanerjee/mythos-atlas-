/** Versioned 64-bit FNV-1a hashing over NFC-normalized UTF-8 strings. */
export const HASH_ALGORITHM_VERSION = "fnv1a-64-utf8-v1";

export type Uint64Pair = { high: number; low: number };

const FNV_OFFSET: Uint64Pair = { high: 0xcbf29ce4, low: 0x84222325 };
const FNV_PRIME_LOW = 0x000001b3;
const FNV_PRIME_HIGH = 0x00000100;
const UINT32_RANGE = 0x1_0000_0000;

function multiply32(a: number, b: number): Uint64Pair {
  const a0 = a & 0xffff;
  const a1 = a >>> 16;
  const b0 = b & 0xffff;
  const b1 = b >>> 16;
  const p0 = a0 * b0;
  const p1 = a1 * b0;
  const p2 = a0 * b1;
  const p3 = a1 * b1;
  const middle = (p0 >>> 16) + (p1 & 0xffff) + (p2 & 0xffff);
  return {
    low: (((middle & 0xffff) << 16) | (p0 & 0xffff)) >>> 0,
    high: (p3 + (p1 >>> 16) + (p2 >>> 16) + (middle >>> 16)) >>> 0,
  };
}

export function hash64Bytes(bytes: Uint8Array, initial: Uint64Pair = FNV_OFFSET): Uint64Pair {
  let high = initial.high >>> 0;
  let low = initial.low >>> 0;
  for (const byte of bytes) {
    low = (low ^ byte) >>> 0;
    const product = multiply32(low, FNV_PRIME_LOW);
    high = (
      product.high +
      Math.imul(high, FNV_PRIME_LOW) +
      Math.imul(low, FNV_PRIME_HIGH)
    ) >>> 0;
    low = product.low;
  }
  return { high, low };
}

export function hash64String(value: string): Uint64Pair {
  const normalized = value.normalize("NFC");
  return hash64Bytes(new TextEncoder().encode(normalized));
}

export function hash64Hex(value: string): string {
  const hash = hash64String(value);
  return hash.high.toString(16).padStart(8, "0") + hash.low.toString(16).padStart(8, "0");
}

export function deriveSeed(rootSeed: string, streamId: string): { state: Uint64Pair; sequence: Uint64Pair } {
  const root = rootSeed.normalize("NFC");
  const stream = streamId.normalize("NFC");
  return {
    state: hash64String(`mythos-atlas|seed|v1|${root}|${stream}`),
    sequence: hash64String(`mythos-atlas|sequence|v1|${stream}|${root}`),
  };
}
