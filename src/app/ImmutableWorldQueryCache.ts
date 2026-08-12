import type { HeightfieldCollisionSample } from '../collision/index.ts';

const DEFAULT_VOXEL_CAPACITY = 4_096;
const DEFAULT_HEIGHTFIELD_CAPACITY = 2_048;

function requireCapacity(value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`Immutable query cache capacity must be a positive integer, received ${value}`);
  }
  return value;
}

function requireIntegerCoordinate(label: string, value: number): number {
  if (!Number.isInteger(value)) {
    throw new TypeError(`${label} must be an integer, received ${value}`);
  }
  return value;
}

/**
 * A bounded memo of immutable voxel solidity. String tuple keys are deliberate:
 * they preserve every signed integer coordinate without packing collisions.
 */
export class ImmutableVoxelOccupancyCache {
  private readonly values = new Map<string, boolean>();
  private readonly capacity: number;
  private readonly sample: (x: number, y: number, z: number) => boolean;

  constructor(
    sample: (x: number, y: number, z: number) => boolean,
    capacity = DEFAULT_VOXEL_CAPACITY,
  ) {
    this.sample = sample;
    this.capacity = requireCapacity(capacity);
  }

  isSolidVoxel(x: number, y: number, z: number): boolean {
    const cellX = requireIntegerCoordinate('Voxel X', x);
    const cellY = requireIntegerCoordinate('Voxel Y', y);
    const cellZ = requireIntegerCoordinate('Voxel Z', z);
    const key = `${cellX}:${cellY}:${cellZ}`;
    const cached = this.values.get(key);
    if (cached !== undefined) return cached;

    const value = this.sample(cellX, cellY, cellZ);
    if (this.values.size >= this.capacity) this.values.clear();
    this.values.set(key, value);
    return value;
  }

  get size(): number {
    return this.values.size;
  }
}

/**
 * sampleHeightfieldCollision depends only on the floored X/Z cell, clearance,
 * and immutable world seed. Cache that exact fact while accepting continuous
 * movement coordinates at the public seam.
 */
export class ImmutableHeightfieldCollisionCache {
  private readonly values = new Map<string, HeightfieldCollisionSample>();
  private readonly capacity: number;
  private readonly sample: (x: number, z: number, clearanceVoxels: number) => HeightfieldCollisionSample;

  constructor(
    sample: (x: number, z: number, clearanceVoxels: number) => HeightfieldCollisionSample,
    capacity = DEFAULT_HEIGHTFIELD_CAPACITY,
  ) {
    this.sample = sample;
    this.capacity = requireCapacity(capacity);
  }

  get(x: number, z: number, clearanceVoxels = 2): HeightfieldCollisionSample {
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      throw new TypeError(`Heightfield coordinates must be finite, received ${x},${z}`);
    }
    const clearance = requireIntegerCoordinate('Heightfield clearance', clearanceVoxels);
    const cellX = Math.floor(x);
    const cellZ = Math.floor(z);
    const key = `${cellX}:${cellZ}:${clearance}`;
    const cached = this.values.get(key);
    if (cached !== undefined) return cached;

    const value = this.sample(cellX, cellZ, clearance);
    if (this.values.size >= this.capacity) this.values.clear();
    this.values.set(key, value);
    return value;
  }

  get size(): number {
    return this.values.size;
  }
}
