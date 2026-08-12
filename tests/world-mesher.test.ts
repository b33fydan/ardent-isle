// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  CHUNK_SIZE,
  MATERIAL_COLOR_WEATHERING,
  getLandmarkDefinition,
  buildChunkGeometry,
  generateChunk,
  getChunkGeometryStats,
  sampleVoxel,
  sampleVoxelColor,
  sampleVoxelWeathering,
  sampleWorldCell,
  type VoxelSampler,
} from "../src/world/index.ts";

function luminance(color): number {
  return color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
}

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

test("world-coordinate colors are exactly reproducible for a stable seed", () => {
  const voxel = { material: "grass", source: "terrain" } as const;
  const first = sampleVoxelColor("weather-seed", -17, 4, 23, voxel).toArray();
  const second = sampleVoxelColor("weather-seed", -17, 4, 23, voxel).toArray();
  const otherSeed = sampleVoxelColor("other-weather-seed", -17, 4, 23, voxel).toArray();

  assert.deepEqual(second, first);
  assert.notDeepEqual(otherSeed, first);
});

test("neighboring chunks agree on weathering at the same seam coordinate", () => {
  const seed = "seam-weather";
  const west = generateChunk(seed, { x: 0, z: 0 }, 1);
  const east = generateChunk(seed, { x: 1, z: 0 }, 1);
  const westHaloX = west.origin.x + CHUNK_SIZE;
  const eastLocalX = east.origin.x;
  const worldZ = west.origin.z + 7;
  const voxel = { material: "stone", source: "terrain" } as const;

  assert.equal(westHaloX, eastLocalX);
  assert.deepEqual(
    sampleVoxelColor(west.seed, westHaloX, 5, worldZ, voxel).toArray(),
    sampleVoxelColor(east.seed, eastLocalX, 5, worldZ, voxel).toArray(),
  );
});

test("the Crown route occupies three broad terrain terraces without voxel speckle", () => {
  const seed = "ardent-isle:slice-1";
  const bandsByRole = new Map();
  const luminanceByRoleAndBand = new Map();

  for (let worldZ = -45; worldZ <= 5; worldZ += 1) {
    for (let worldX = -52; worldX <= 5; worldX += 1) {
      const cell = sampleWorldCell(seed, worldX, worldZ);
      if (!cell || !["grass", "heath", "path"].includes(cell.surface)) continue;
      const y = cell.height - 1;
      const voxel = sampleVoxel(seed, worldX, y, worldZ);
      if (!voxel || voxel.material !== cell.surface || voxel.source !== "terrain") continue;
      const sampled = sampleVoxelWeathering(seed, worldX, y, worldZ, voxel);
      const key = `${voxel.material}:${sampled.valueBand}`;
      const roleBands = bandsByRole.get(voxel.material) ?? new Set();
      roleBands.add(sampled.valueBand);
      bandsByRole.set(voxel.material, roleBands);
      const roleLuminances = luminanceByRoleAndBand.get(key) ?? [];
      roleLuminances.push(luminance(sampleVoxelColor(seed, worldX, y, worldZ, voxel)));
      luminanceByRoleAndBand.set(key, roleLuminances);
    }
  }

  for (const role of ["grass", "heath", "path"]) {
    assert.deepEqual([...bandsByRole.get(role)].sort(), [0, 1, 2], `${role} band occupancy`);
    const means = [0, 1, 2].map((band) => {
      const samples = luminanceByRoleAndBand.get(`${role}:${band}`);
      return samples.reduce((sum, value) => sum + value, 0) / samples.length;
    });
    assert.ok(means[1] - means[0] >= 0.015, `${role} low/mid separation`);
    assert.ok(means[2] - means[1] >= 0.015, `${role} mid/high separation`);
  }
});

test("Cinder Crown masonry occupies three readable mid and dark value bands", () => {
  const seed = "ardent-isle:slice-1";
  const crown = getLandmarkDefinition("cinder-crown");
  assert.ok(crown);
  const anchorCell = sampleWorldCell(seed, crown.anchor.x, crown.anchor.z);
  assert.ok(anchorCell);

  for (const material of ["cinder-stone", "dark-stone"] as const) {
    const samplesByBand = [[], [], []];
    for (const candidate of crown.blocks) {
      if (candidate.material !== material) continue;
      const worldX = crown.anchor.x + candidate.dx;
      const worldZ = crown.anchor.z + candidate.dz;
      const y = anchorCell.height + candidate.dy;
      const voxel = sampleVoxel(seed, worldX, y, worldZ);
      assert.equal(voxel?.landmarkId, "cinder-crown");
      const sampled = sampleVoxelWeathering(seed, worldX, y, worldZ, voxel);
      samplesByBand[sampled.valueBand].push({
        value: sampled.valueScale,
        luminance: luminance(sampleVoxelColor(seed, worldX, y, worldZ, voxel)),
      });
    }

    assert.ok(samplesByBand.every((samples) => samples.length > 0), `${material} band occupancy`);
    const means = samplesByBand.map((samples) =>
      samples.reduce((sum, sample) => sum + sample.luminance, 0) / samples.length
    );
    assert.ok(means[0] < means[1] && means[1] < means[2], `${material} luminance ordering`);
    assert.ok(means[2] - means[0] >= 0.04, `${material} total band separation`);
  }
});

test("surface patina and dark strata are meaningful but remain inside role bounds", () => {
  for (const material of ["grass", "stone", "dark-stone", "leaf"] as const) {
    const profile = MATERIAL_COLOR_WEATHERING[material];
    const source = material === "dark-stone" ? "landmark" : material === "leaf" ? "feature" : "terrain";
    const values = [];
    const luminances = [];

    for (let z = -36; z <= 12; z += 3) {
      for (let x = -48; x <= 12; x += 3) {
        const y = 3 + Math.abs((x + z) % 8);
        const voxel = { material, source } as const;
        const sampled = sampleVoxelWeathering("bounded-weather", x, y, z, voxel);
        values.push(sampled.valueScale);
        luminances.push(luminance(sampleVoxelColor("bounded-weather", x, y, z, voxel)));
        assert.ok(sampled.valueScale >= profile.valueMin - Number.EPSILON);
        assert.ok(sampled.valueScale <= profile.valueMax + Number.EPSILON);
        assert.ok(sampled.patinaMix >= profile.patinaMin - Number.EPSILON);
        assert.ok(sampled.patinaMix <= profile.patinaMax + Number.EPSILON);
      }
    }

    assert.ok(Math.max(...values) - Math.min(...values) >= 0.035, `${material} value range`);
    assert.ok(Math.max(...luminances) - Math.min(...luminances) >= 0.008, `${material} color range`);
  }
});

test("weathering changes only color bytes, not batched voxel geometry architecture", () => {
  const firstChunk = generateChunk("architecture-color-a", { x: 0, z: 0 });
  const secondChunk = generateChunk("architecture-color-b", { x: 0, z: 0 });
  const sampler: VoxelSampler = (x, y, z) =>
    y === 4 && z >= 2 && z <= 4 && x >= 3 && x <= 6
      ? { material: "dark-stone", solid: true, source: "landmark" }
      : null;
  const first = buildChunkGeometry(firstChunk, sampler);
  const second = buildChunkGeometry(secondChunk, sampler);

  assert.deepEqual(getChunkGeometryStats(second), getChunkGeometryStats(first));
  assert.deepEqual(second.getAttribute("position").array, first.getAttribute("position").array);
  assert.deepEqual(second.getAttribute("normal").array, first.getAttribute("normal").array);
  assert.deepEqual(second.index?.array, first.index?.array);
  assert.notDeepEqual(second.getAttribute("color").array, first.getAttribute("color").array);
  assert.equal(first.groups.length, 0);
  assert.equal(second.groups.length, 0);
  assert.equal(first.type, "BufferGeometry");
  assert.equal(second.type, "BufferGeometry");

  first.dispose();
  second.dispose();
});

test("Cinder Crown body-band changes only colors, never geometry bytes", () => {
  const seed = "ardent-isle:slice-1";
  const chunk = generateChunk(seed, { x: -3, z: -3 });
  const remapCinderToDark: VoxelSampler = (x, y, z) => {
    const sampled = sampleVoxel(seed, x, y, z);
    if (sampled?.material !== "cinder-stone") return sampled;
    return { ...sampled, material: "dark-stone" };
  };
  const banded = buildChunkGeometry(chunk);
  const darkBody = buildChunkGeometry(chunk, remapCinderToDark);

  assert.deepEqual(getChunkGeometryStats(banded), getChunkGeometryStats(darkBody));
  assert.deepEqual(banded.getAttribute("position").array, darkBody.getAttribute("position").array);
  assert.deepEqual(banded.getAttribute("normal").array, darkBody.getAttribute("normal").array);
  assert.deepEqual(banded.index?.array, darkBody.index?.array);
  assert.notDeepEqual(banded.getAttribute("color").array, darkBody.getAttribute("color").array);

  banded.dispose();
  darkBody.dispose();
});
