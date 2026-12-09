import { hash64Hex } from "./hash";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** Stable JSON: sorted object keys, NFC strings, finite numbers, no undefined values. */
export function canonicalStringify(value: JsonValue): string {
  if (value === null || typeof value === "boolean") return JSON.stringify(value) as string;
  if (typeof value === "string") return JSON.stringify(value.normalize("NFC")) as string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Canonical JSON does not allow non-finite numbers.");
    return JSON.stringify(Object.is(value, -0) ? 0 : value) as string;
  }
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(",")}]`;
  const object = value as { [key: string]: JsonValue };
  const normalizedEntries = Object.keys(object)
    .map((key) => ({ original: key, normalized: key.normalize("NFC") }))
    .sort((a, b) => a.normalized < b.normalized ? -1 : a.normalized > b.normalized ? 1 : 0);
  for (let index = 1; index < normalizedEntries.length; index++) {
    if (normalizedEntries[index - 1].normalized === normalizedEntries[index].normalized) {
      throw new TypeError("Canonical JSON keys collide after Unicode normalization.");
    }
  }
  return `{${normalizedEntries.map(({ original, normalized }) => {
    const child = object[original];
    if (child === undefined) throw new TypeError(`Canonical JSON does not allow undefined at key: ${original}`);
    return `${JSON.stringify(normalized)}:${canonicalStringify(child)}`;
  }).join(",")}}`;
}

export function canonicalHash(value: JsonValue): string {
  return hash64Hex(canonicalStringify(value));
}

export function quantizeUnit(value: number, steps = 65535): number {
  if (!Number.isFinite(value) || !Number.isSafeInteger(steps) || steps < 1) {
    throw new RangeError("quantizeUnit requires a finite value and positive integer step count.");
  }
  return Math.round(Math.max(0, Math.min(1, value)) * steps);
}
