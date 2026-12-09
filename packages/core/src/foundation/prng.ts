import { deriveSeed, type Uint64Pair } from "./hash";

const UINT32_RANGE = 0x1_0000_0000;
const MULTIPLIER_LOW = 0x4c957f2d;
const MULTIPLIER_HIGH = 0x5851f42d;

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

function add64(a: Uint64Pair, b: Uint64Pair): Uint64Pair {
  const lowSum = a.low + b.low;
  return {
    low: lowSum >>> 0,
    high: (a.high + b.high + (lowSum >= UINT32_RANGE ? 1 : 0)) >>> 0,
  };
}

/**
 * PCG-XSH-RR 64/32. The entire implementation uses 32-bit words and
 * Math.imul, so it does not require BigInt on older mobile runtimes.
 */
export class Pcg32 {
  private state: Uint64Pair = { high: 0, low: 0 };
  private readonly increment: Uint64Pair;

  constructor(initialState: Uint64Pair, initialSequence: Uint64Pair) {
    this.increment = {
      high: ((initialSequence.high << 1) | (initialSequence.low >>> 31)) >>> 0,
      low: ((initialSequence.low << 1) | 1) >>> 0,
    };
    this.nextUint32();
    this.state = add64(this.state, initialState);
    this.nextUint32();
  }

  nextUint32(): number {
    const old = this.state;
    const product = multiply32(old.low, MULTIPLIER_LOW);
    const nextHigh = (
      Math.imul(old.high, MULTIPLIER_LOW) +
      Math.imul(old.low, MULTIPLIER_HIGH) +
      product.high
    ) >>> 0;
    this.state = add64({ high: nextHigh, low: product.low }, this.increment);

    const shiftedHigh = old.high >>> 18;
    const shiftedLow = ((old.low >>> 18) | (old.high << 14)) >>> 0;
    const xorHigh = (shiftedHigh ^ old.high) >>> 0;
    const xorLow = (shiftedLow ^ old.low) >>> 0;
    const xorshifted = ((xorLow >>> 27) | (xorHigh << 5)) >>> 0;
    const rotation = old.high >>> 27;
    return ((xorshifted >>> rotation) | (xorshifted << ((-rotation) & 31))) >>> 0;
  }

  nextFloat(): number {
    return this.nextUint32() / UINT32_RANGE;
  }

  /** Uniform integer in [minimum, maximum], using rejection rather than modulo bias. */
  nextInt(minimum: number, maximum: number): number {
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || maximum < minimum) {
      throw new RangeError("nextInt requires safe integer bounds with maximum >= minimum.");
    }
    const span = maximum - minimum + 1;
    if (span < 1 || span > UINT32_RANGE) {
      throw new RangeError("nextInt range must contain between 1 and 2^32 values.");
    }
    const limit = Math.floor(UINT32_RANGE / span) * span;
    let value: number;
    do value = this.nextUint32(); while (value >= limit);
    return minimum + (value % span);
  }
}

export function createRandomStream(rootSeed: string, streamId: string): Pcg32 {
  if (!streamId) throw new Error("A non-empty random stream ID is required.");
  const derived = deriveSeed(rootSeed, streamId);
  return new Pcg32(derived.state, derived.sequence);
}

/** Compatibility helper for the original preview UI. Prefer named streams in new code. */
export function createRandom(seed: string): () => number {
  const stream = createRandomStream(seed, "legacy.default");
  return () => stream.nextFloat();
}
