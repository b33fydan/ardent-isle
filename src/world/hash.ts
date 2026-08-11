import type { WorldSeed } from "./types.ts";

function avalanche(value: number): number {
  let result = value >>> 0;
  result ^= result >>> 16;
  result = Math.imul(result, 0x7feb352d);
  result ^= result >>> 15;
  result = Math.imul(result, 0x846ca68b);
  result ^= result >>> 16;
  return result >>> 0;
}

export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return avalanche(hash);
}

export function normalizeSeed(seed: WorldSeed): number {
  return typeof seed === "number" ? avalanche(seed | 0) : hashString(seed);
}

/**
 * Coordinate hash with no mutable PRNG state. A sample is identical regardless
 * of which chunk was requested first or how many unrelated samples were made.
 */
export function hashWorld(
  seed: WorldSeed,
  x: number,
  z: number,
  salt: number | string = 0,
): number {
  const seedHash = normalizeSeed(seed);
  const saltHash = typeof salt === "number" ? avalanche(salt | 0) : hashString(salt);
  let value = seedHash ^ saltHash;
  value = avalanche(value ^ Math.imul(x | 0, 0x9e3779b1));
  value = avalanche(value ^ Math.imul(z | 0, 0x85ebca77));
  return value >>> 0;
}

export function hashUnit(
  seed: WorldSeed,
  x: number,
  z: number,
  salt: number | string = 0,
): number {
  return hashWorld(seed, x, z, salt) / 0x1_0000_0000;
}

function smooth(value: number): number {
  return value * value * (3 - 2 * value);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Stable value noise assembled entirely from integer coordinate hashes. */
export function valueNoise2D(
  seed: WorldSeed,
  x: number,
  z: number,
  scale: number,
  salt: number | string = 0,
): number {
  const scaledX = x / scale;
  const scaledZ = z / scale;
  const x0 = Math.floor(scaledX);
  const z0 = Math.floor(scaledZ);
  const tx = smooth(scaledX - x0);
  const tz = smooth(scaledZ - z0);
  const n00 = hashUnit(seed, x0, z0, salt);
  const n10 = hashUnit(seed, x0 + 1, z0, salt);
  const n01 = hashUnit(seed, x0, z0 + 1, salt);
  const n11 = hashUnit(seed, x0 + 1, z0 + 1, salt);
  return lerp(lerp(n00, n10, tx), lerp(n01, n11, tx), tz);
}

