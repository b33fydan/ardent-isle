// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  buildChunkGeometry,
  generateChunk,
  getChunkGeometryStats,
  type VoxelSampler,
} from "../src/world/index.ts";

test("chunk mesher emits six colored faces for one isolated strict voxel", () => {
  const chunk = generateChunk("isolated-voxel", { x: 0, z: 0 });
  const sampler: VoxelSampler = (x, y, z) =>
    x === chunk.origin.x && y === 2 && z === chunk.origin.z
      ? { material: "ember", solid: true, source: "landmark" }
      : null;
  const geometry = buildChunkGeometry(chunk, sampler);
  const stats = getChunkGeometryStats(geometry);

  assert.deepEqual(stats, {
    solidVoxelCount: 1,
    exposedFaceCount: 6,
    triangleCount: 12,
    vertexCount: 24,
  });
  assert.equal(geometry.getAttribute("position").count, 24);
  assert.equal(geometry.getAttribute("normal").count, 24);
  assert.equal(geometry.getAttribute("color").count, 24);
  assert.equal(geometry.index?.count, 36);
  assert.equal(geometry.userData.chunkKey, "0:0");
  assert.deepEqual(geometry.userData.chunkOrigin, { x: 0, z: 0 });
  geometry.dispose();
});

test("adjacent voxels cull their shared faces in one batched geometry", () => {
  const chunk = generateChunk("two-voxels", { x: 0, z: 0 });
  const sampler: VoxelSampler = (x, y, z) =>
    y === 3 && z === 0 && (x === 0 || x === 1)
      ? { material: "pale-stone", solid: true, source: "landmark" }
      : null;
  const geometry = buildChunkGeometry(chunk, sampler);
  const stats = getChunkGeometryStats(geometry);
  assert.equal(stats?.solidVoxelCount, 2);
  assert.equal(stats?.exposedFaceCount, 10);
  assert.equal(stats?.triangleCount, 20);
  assert.equal(geometry.getAttribute("position").count, 40);
  geometry.dispose();
});

test("generated terrain produces indexed vertex-colored geometry with no per-voxel objects", () => {
  const chunk = generateChunk("representative-mesh", { x: -3, z: -2 });
  const geometry = buildChunkGeometry(chunk);
  const stats = getChunkGeometryStats(geometry);

  assert.ok(stats);
  assert.ok(stats.solidVoxelCount > chunk.size ** 2);
  assert.ok(stats.exposedFaceCount > chunk.size ** 2);
  assert.ok(stats.exposedFaceCount < stats.solidVoxelCount * 6);
  assert.equal(stats.triangleCount, stats.exposedFaceCount * 2);
  assert.equal(geometry.getAttribute("color").count, stats.vertexCount);
  assert.ok(geometry.index);
  assert.ok(geometry.boundingBox);
  assert.ok(geometry.boundingSphere);
  geometry.dispose();
});
