// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ImmutableHeightfieldCollisionCache,
  ImmutableVoxelOccupancyCache,
} from '../src/app/ImmutableWorldQueryCache.ts';
import { sampleHeightfieldCollision } from '../src/collision/index.ts';
import {
  DEFAULT_WORLD_SEED,
  WORLD_MIN_CELL,
  sampleVoxel,
} from '../src/world/index.ts';

test('heightfield cache preserves exact immutable collision truth across negative authored terrain', () => {
  let misses = 0;
  const cache = new ImmutableHeightfieldCollisionCache((x, z, clearance) => {
    misses += 1;
    return sampleHeightfieldCollision(DEFAULT_WORLD_SEED, x, z, clearance);
  }, 32);
  const positions = [
    [-20.5, -15], // near pad
    [-21.9, -15.34], // Retrieval Span cut/rift
    [-20.34, -19], // blocked radius cell
    [-9.25, -9.25], // ordinary descending step
    [WORLD_MIN_CELL, WORLD_MIN_CELL], // finite-world boundary
  ];

  for (const [x, z] of positions) {
    const expected = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, x, z);
    const first = cache.get(x, z);
    const second = cache.get(x + 0.01, z + 0.01);
    assert.deepEqual(first, expected);
    assert.strictEqual(second, first, 'continuous positions in one integer cell share one immutable fact');
  }
  assert.equal(misses, positions.length);
});

test('voxel cache keys preserve signed integer triplets and exact boundary occupancy', () => {
  let misses = 0;
  const cache = new ImmutableVoxelOccupancyCache((x, y, z) => {
    misses += 1;
    return sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)?.solid ?? false;
  }, 32);
  const cells = [
    [-1, 23, 4],
    [-12, 3, 4],
    [-21, 6, -19],
    [WORLD_MIN_CELL, 0, WORLD_MIN_CELL],
    [WORLD_MIN_CELL - 1, 0, WORLD_MIN_CELL],
  ];

  for (const [x, y, z] of cells) {
    const expected = sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)?.solid ?? false;
    assert.equal(cache.isSolidVoxel(x, y, z), expected);
    assert.equal(cache.isSolidVoxel(x, y, z), expected);
  }
  assert.equal(misses, cells.length, 'distinct signed tuples never alias and repeated tuples hit');
});

test('immutable query caches stay bounded with deterministic clear-on-cap eviction', () => {
  let voxelMisses = 0;
  const voxels = new ImmutableVoxelOccupancyCache((x) => {
    voxelMisses += 1;
    return x % 2 === 0;
  }, 2);
  voxels.isSolidVoxel(0, 0, 0);
  voxels.isSolidVoxel(1, 0, 0);
  voxels.isSolidVoxel(2, 0, 0);
  assert.equal(voxels.size, 1);
  voxels.isSolidVoxel(0, 0, 0);
  assert.equal(voxelMisses, 4, 'the cleared oldest generation is sampled again deterministically');
});
