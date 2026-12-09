import { deriveSeed } from "./hash";

const MASK_64 = (1n << 64n) - 1n;
const MULTIPLIER = 6364136223846793005n;
const UINT32_RANGE = 0x1_0000_0000;

/** PCG-XSH-RR 64/32. All state arithmetic is explicitly reduced modulo 2^64. */
export class Pcg32 {
  private state = 0n;
  private readonly increment: bigint;

  constructor(initialState: bigint, initialSequence: bigint) {
    this.increment = ((initialSequence << 1n) | 1n) & MASK_64;
    this.nextUint32();
    this.state = (this.state + initialState) & MASK_64;
    this.nextUint32();
  }

  nextUint32(): number {
    const oldState = this.state;
    this.state = (oldState * MULTIPLIER + this.increment) & MASK_64;
    const shifted = Number(((oldState >> 18n) ^ oldState) >> 27n) >>> 0;
    const rotation = Number(oldState >> 59n) & 31;
    return ((shifted >>> rotation) | (shifted << ((-rotation) & 31))) >>> 0;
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

/** Independent deterministic stream. Adding draws to one stream cannot shift another. */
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
