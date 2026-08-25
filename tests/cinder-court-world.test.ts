// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  CINDER_ROAD_ENCOUNTER,
  DEFAULT_WORLD_SEED,
  RETRIEVAL_SPAN_ROUTE_DIGEST,
  buildChunkGeometry,
  enumerateWorldChunks,
  generateChunk,
  getChunkGeometryStats,
  getEncounterDefinitionsForChunk,
  getGrappleAnchorsForChunk,
  sampleVoxel,
  sampleWorldCell,
} from "../src/world/index.ts";

test("ChunkData carries exactly one plain Cinder Court definition from its authored owner", () => {
  const chunks = enumerateWorldChunks().map((coord) => generateChunk(DEFAULT_WORLD_SEED, coord));
  const owners = chunks.filter((chunk) => chunk.encounters.some(
    (definition) => definition.id === CINDER_ROAD_ENCOUNTER.id,
  ));

  assert.equal(owners.length, 1);
  assert.equal(owners[0]?.key, "-3:-3");
  assert.deepEqual(
    owners[0]?.encounters.filter((definition) => definition.id === CINDER_ROAD_ENCOUNTER.id),
    [CINDER_ROAD_ENCOUNTER],
  );
  assert.equal(Object.isFrozen(owners[0]?.encounters), true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(owners[0]?.encounters)),
    owners[0]?.encounters,
  );

  const forward = chunks.map((chunk) => [chunk.key, JSON.stringify(chunk.encounters)]);
  const reverse = [...enumerateWorldChunks()].reverse().map((coord) => {
    const chunk = generateChunk(DEFAULT_WORLD_SEED, coord);
    return [chunk.key, JSON.stringify(chunk.encounters)];
  }).reverse();
  assert.deepEqual(reverse, forward, "encounter ownership is independent of chunk load order");
});

test("encounter metadata changes zero terrain, voxel, material, or geometry bytes", () => {
  const beforeCells = CINDER_ROAD_ENCOUNTER.floorCells.map(({ x, z }) => ({
    cell: sampleWorldCell(DEFAULT_WORLD_SEED, x, z),
    voxels: [6, 7, 8, 9, 10].map((y) => sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)),
  }));
  const chunk = generateChunk(DEFAULT_WORLD_SEED, CINDER_ROAD_ENCOUNTER.ownerChunk, 1);
  const withoutEncounterMetadata = Object.freeze({
    ...chunk,
    encounters: Object.freeze([]),
  });
  const withMetadata = buildChunkGeometry(chunk);
  const withoutMetadata = buildChunkGeometry(withoutEncounterMetadata);

  try {
    assert.deepEqual(getChunkGeometryStats(withMetadata), getChunkGeometryStats(withoutMetadata));
    for (const attributeName of ["position", "normal", "color"] as const) {
      assert.deepEqual(
        withMetadata.getAttribute(attributeName).array,
        withoutMetadata.getAttribute(attributeName).array,
        `${attributeName} bytes ignore encounter metadata`,
      );
    }
    assert.deepEqual(withMetadata.index?.array, withoutMetadata.index?.array);

    getEncounterDefinitionsForChunk(CINDER_ROAD_ENCOUNTER.ownerChunk);
    const afterCells = CINDER_ROAD_ENCOUNTER.floorCells.map(({ x, z }) => ({
      cell: sampleWorldCell(DEFAULT_WORLD_SEED, x, z),
      voxels: [6, 7, 8, 9, 10].map((y) => sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)),
    }));
    assert.deepEqual(afterCells, beforeCells);
  } finally {
    withMetadata.dispose();
    withoutMetadata.dispose();
  }
});

test("Slice 2A grapple-anchor serialization remains byte-identical around encounter generation", () => {
  const anchorOwnerCoords = [
    { x: -3, z: -2 },
    { x: -2, z: -2 },
    { x: 0, z: 0 },
  ] as const;

  for (const coord of anchorOwnerCoords) {
    const expected = JSON.stringify(getGrappleAnchorsForChunk(coord));
    const before = JSON.stringify(generateChunk(DEFAULT_WORLD_SEED, coord).grappleAnchors);
    getEncounterDefinitionsForChunk(CINDER_ROAD_ENCOUNTER.ownerChunk);
    const after = JSON.stringify(generateChunk(DEFAULT_WORLD_SEED, coord).grappleAnchors);
    assert.equal(before, expected);
    assert.equal(after, expected);
  }
  assert.equal(RETRIEVAL_SPAN_ROUTE_DIGEST, "retrieval-span-v1:6b157a89");
});
