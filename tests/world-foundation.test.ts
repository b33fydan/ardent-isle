// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import {
  CHUNK_SIZE,
  LANDMARKS,
  PRESENTATION_ROUTE_POINTS,
  WORLD_CHUNKS_PER_AXIS,
  WORLD_MAX_CELL_EXCLUSIVE,
  WORLD_MIN_CELL,
  WorldStateStore,
  chunkKey,
  enumerateWorldChunks,
  generateChunk,
  getChunkCell,
  getInteriorCells,
  isPathCell,
  sampleVoxel,
  sampleWorldCell,
  worldToChunk,
  worldToLocal,
  type WorldStateSnapshot,
} from "../src/world/index.ts";
import {
  resolveHeightfieldMove,
  sampleHeightfieldCollision,
} from "../src/collision/index.ts";

const SEED = "world-foundation-smoke";

test("finite world enumerates its square footprint without coordinate drift", () => {
  const chunks = enumerateWorldChunks();
  assert.equal(chunks.length, WORLD_CHUNKS_PER_AXIS ** 2);
  assert.deepEqual(worldToChunk(-1, -1), { x: -1, z: -1 });
  assert.deepEqual(worldToLocal(-1, -1), { x: CHUNK_SIZE - 1, z: CHUNK_SIZE - 1 });
  assert.equal(new Set(chunks.map(chunkKey)).size, chunks.length);
});

test("representative traversal retains terrain beyond the 1600x900 camera footprint", () => {
  const representativeTravel = 65;
  const cameraCoverageEnvelope = 38;
  assert.ok(WORLD_MIN_CELL <= -representativeTravel - cameraCoverageEnvelope);
  assert.ok(WORLD_MAX_CELL_EXCLUSIVE > representativeTravel + cameraCoverageEnvelope);
});

test("chunk generation is independent of load order", () => {
  const requested = [
    { x: -3, z: -2 },
    { x: 0, z: 0 },
    { x: 3, z: 2 },
    { x: -7, z: 7 },
  ] as const;
  const forward = new Map(requested.map((coord) => [chunkKey(coord), JSON.stringify(generateChunk(SEED, coord))]));
  const reverse = new Map(
    [...requested].reverse().map((coord) => [chunkKey(coord), JSON.stringify(generateChunk(SEED, coord))]),
  );

  for (const coord of requested) {
    assert.equal(reverse.get(chunkKey(coord)), forward.get(chunkKey(coord)));
  }
  assert.notEqual(
    JSON.stringify(generateChunk("a-different-seed", requested[1])),
    forward.get(chunkKey(requested[1])),
  );
});

test("one-cell halos agree across a chunk border", () => {
  const west = generateChunk(SEED, { x: 0, z: 0 }, 1);
  const east = generateChunk(SEED, { x: 1, z: 0 }, 1);

  // Both chunks sample the west interior edge (11) and east interior edge (12).
  for (let z = -1; z <= CHUNK_SIZE; z += 1) {
    for (const x of [CHUNK_SIZE - 1, CHUNK_SIZE]) {
      assert.deepEqual(getChunkCell(west, x, z), getChunkCell(east, x, z));
    }
  }
  assert.equal(getInteriorCells(west).length, CHUNK_SIZE ** 2);
  assert.equal(getInteriorCells(east).length, CHUNK_SIZE ** 2);
});

test("authored landmarks have stable unique ownership while stamps cross seams", () => {
  const generated = enumerateWorldChunks().map((coord) => generateChunk(SEED, coord));
  const ownedIds = generated.flatMap((chunk) => chunk.landmarks.map((landmark) => landmark.id));
  assert.equal(ownedIds.length, LANDMARKS.length);
  assert.equal(new Set(ownedIds).size, LANDMARKS.length);
  assert.deepEqual(new Set(ownedIds), new Set(LANDMARKS.map((landmark) => landmark.id)));

  for (const landmark of LANDMARKS) {
    const blockCoordinates = landmark.blocks.map((block) => `${block.dx}:${block.dy}:${block.dz}`);
    assert.equal(
      new Set(blockCoordinates).size,
      blockCoordinates.length,
      `${landmark.id} must not contain duplicate authored voxel coordinates`,
    );
    for (const block of landmark.blocks) {
      assert.ok(block.dx >= landmark.footprint.minX && block.dx <= landmark.footprint.maxX);
      assert.ok(block.dz >= landmark.footprint.minZ && block.dz <= landmark.footprint.maxZ);
    }
    const owner = worldToChunk(landmark.anchor.x, landmark.anchor.z);
    const ownerChunk = generated.find((chunk) => chunk.key === chunkKey(owner));
    assert.ok(ownerChunk?.landmarks.some((instance) => instance.id === landmark.id));

    const touchedChunks = new Set(
      landmark.blocks.map((block) =>
        chunkKey(worldToChunk(landmark.anchor.x + block.dx, landmark.anchor.z + block.dz)),
      ),
    );
    assert.ok(touchedChunks.size > 1, `${landmark.id} should exercise cross-chunk stamp sampling`);

    const firstBlock = landmark.blocks[0];
    assert.ok(firstBlock);
    const instance = ownerChunk.landmarks.find((candidate) => candidate.id === landmark.id);
    assert.ok(instance);
    const voxel = sampleVoxel(
      SEED,
      landmark.anchor.x + firstBlock.dx,
      instance.anchor.y + firstBlock.dy,
      landmark.anchor.z + firstBlock.dz,
    );
    assert.equal(voxel?.landmarkId, landmark.id);
  }
});

test("presentation route gives spawn and the two-chunk destination distinct landmark silhouettes", () => {
  const gate = LANDMARKS.find((landmark) => landmark.id === "weeping-gate");
  const bell = LANDMARKS.find((landmark) => landmark.id === "hollow-bell");
  assert.ok(gate);
  assert.ok(bell);
  assert.ok(Math.hypot(gate.anchor.x, gate.anchor.z) < 13, "gate should dominate the spawn tableau");
  assert.ok(
    Math.hypot(bell.anchor.x - 24, bell.anchor.z - 24) < 8,
    "bell should dominate the positive two-chunk tableau",
  );
  assert.ok(Math.max(...gate.blocks.map((block) => block.dy)) >= 8);
  assert.ok(Math.max(...bell.blocks.map((block) => block.dy)) >= 8);
  assert.notEqual(
    JSON.stringify(gate.blocks.map(({ dx, dy, dz }) => [dx, dy, dz])),
    JSON.stringify(bell.blocks.map(({ dx, dy, dz }) => [dx, dy, dz])),
  );

  const routeViews = [
    { x: 0.5, z: 0.5, landmarkId: "ash-stair" },
    { x: 12.5, z: 8.5, landmarkId: "salt-coil" },
    { x: 24.5, z: 18.5, landmarkId: "shuttered-choir" },
  ] as const;
  const secondary = LANDMARKS.filter((landmark) => landmark.prominence === "secondary");
  assert.deepEqual(secondary.map((landmark) => landmark.id), routeViews.map((view) => view.landmarkId));
  assert.equal(new Set(secondary.map((landmark) => chunkKey(worldToChunk(
    landmark.anchor.x,
    landmark.anchor.z,
  )))).size, routeViews.length);

  for (const view of routeViews) {
    const expected = secondary.find((landmark) => landmark.id === view.landmarkId);
    assert.ok(expected);
    const distance = Math.hypot(expected.anchor.x - view.x, expected.anchor.z - view.z);
    assert.ok(distance < 13, `${expected.id} should read in its 1600x900 route view`);
    const nearest = [...secondary].sort((a, b) => (
      Math.hypot(a.anchor.x - view.x, a.anchor.z - view.z) -
      Math.hypot(b.anchor.x - view.x, b.anchor.z - view.z)
    ))[0];
    assert.equal(nearest?.id, expected.id);
  }

  const silhouettes = new Set(secondary.map((landmark) => JSON.stringify(
    landmark.blocks.map(({ dx, dy, dz }) => [dx, dy, dz]),
  )));
  assert.equal(silhouettes.size, secondary.length);
  assert.ok(
    Math.max(...LANDMARKS.find((landmark) => landmark.id === "shuttered-choir")!.blocks.map((block) => block.dy)) >= 4,
    "the final folding screen must be tall enough to conceal part of the onward road",
  );

  for (const point of PRESENTATION_ROUTE_POINTS.slice(1, -1)) {
    const collision = sampleHeightfieldCollision(SEED, point.x + 0.5, point.z + 0.5);
    assert.equal(collision.blocked, false, `authored route point ${point.x},${point.z} must stay walkable`);
  }
});

test("post-Gate route sustains one deterministic boundary-two destination and walkable cleft", () => {
  const crown = LANDMARKS.find((landmark) => landmark.id === "cinder-crown");
  assert.ok(crown);
  assert.equal(crown.prominence, "major");

  const postGateMajors = LANDMARKS.filter((landmark) => (
    landmark.prominence === "major" && landmark.anchor.x < -8 && landmark.anchor.z < -8
  ));
  assert.deepEqual(postGateMajors.map((landmark) => landmark.id), ["cinder-crown"]);

  const crownChunk = worldToChunk(crown.anchor.x, crown.anchor.z);
  assert.deepEqual(crownChunk, { x: -3, z: -3 });
  assert.ok(
    Math.max(Math.abs(crownChunk.x), Math.abs(crownChunk.z)) > 2,
    "the destination must remain outside the 5x5 spawn-visible chunk set",
  );
  assert.ok(
    Math.hypot(crown.anchor.x - -24, crown.anchor.z - -19) < 12,
    "the crown must dominate the second post-Gate chunk tableau",
  );

  const occupiedX = crown.blocks.map((block) => block.dx);
  const occupiedZ = crown.blocks.map((block) => block.dz);
  assert.ok(Math.max(...occupiedX) - Math.min(...occupiedX) >= 14);
  assert.ok(Math.max(...occupiedZ) - Math.min(...occupiedZ) >= 11);
  assert.ok(Math.max(...crown.blocks.map((block) => block.dy)) >= 10);
  assert.ok(crown.blocks.some((block) => block.dz <= -4 && block.dy >= 7), "rear crown plane");
  assert.ok(crown.blocks.some((block) => block.dz >= -1 && block.dz <= 3), "middle shoulder plane");
  assert.ok(crown.blocks.some((block) => block.dz >= 5), "foreground witness plane");

  const shape = JSON.stringify(crown.blocks.map(({ dx, dy, dz, solid }) => [dx, dy, dz, solid]));
  assert.equal(crown.blocks.length, 304);
  assert.equal(
    createHash("sha256").update(shape).digest("hex"),
    "6bfdc11c22692e16af64a6d6f0a1a65fa7b78c7016ae8747ac0bbbe878cbc81a",
    "the Crown topology may change only through the pinned sightline repair",
  );
  assert.ok(crown.blocks.some((block) => block.material === "cinder-stone"));
  assert.ok(crown.blocks.every((block) => block.material !== "cinder-stone" || block.dy > 0));

  const routeToGate = PRESENTATION_ROUTE_POINTS.slice(0, 7);
  for (let index = 0; index < routeToGate.length - 1; index += 1) {
    const start = routeToGate[index]!;
    const end = routeToGate[index + 1]!;
    assert.ok(
      Math.hypot(end.x - start.x, end.z - start.z) < 11,
      `post-Gate route segment ${index} must not leave an unreadable gap`,
    );
  }

  for (let z = crown.anchor.z + crown.footprint.minZ; z <= crown.anchor.z + crown.footprint.maxZ; z += 1) {
    for (let x = crown.anchor.x + crown.footprint.minX; x <= crown.anchor.x + crown.footprint.maxX; x += 1) {
      if (!isPathCell(x, z)) continue;
      const collision = sampleHeightfieldCollision(SEED, x + 0.5, z + 0.5);
      assert.equal(collision.blocked, false, `Cinder Crown road cleft ${x},${z} must stay open`);
    }
  }
});

test("world-coordinate state survives chunk release, regeneration, and JSON round-trip", () => {
  const coord = { x: -3, z: -2 } as const;
  let liveChunk = generateChunk(SEED, coord);
  const targetCell = getInteriorCells(liveChunk)[17];
  assert.ok(targetCell);

  const state = new WorldStateStore();
  state.setCellState(targetCell, { examined: true, visits: 1 });
  state.setStableEntityState("weeping-gate", { heard: false, phase: "quiet" });
  liveChunk = generateChunk(SEED, { x: 0, z: 0 });
  assert.equal(liveChunk.key, "0:0");

  const restoredChunk = generateChunk(SEED, coord);
  const restoredCell = getChunkCell(restoredChunk, targetCell.x, targetCell.z);
  assert.deepEqual(restoredCell, targetCell);
  assert.deepEqual(state.getCellState(targetCell), { examined: true, visits: 1 });

  const encoded = JSON.stringify(state.snapshot());
  const restoredState = WorldStateStore.fromSnapshot(JSON.parse(encoded) as WorldStateSnapshot);
  assert.deepEqual(restoredState.getCellState(targetCell), { examined: true, visits: 1 });
  assert.deepEqual(restoredState.getStableEntityState("weeping-gate"), {
    heard: false,
    phase: "quiet",
  });
  assert.equal(restoredState.getChunkState(coord).length, 1);
  assert.equal(JSON.stringify(restoredState.snapshot()), encoded);
});

test("heightfield collision distinguishes open ground, blockers, landmarks, and world edge", () => {
  const openCell = sampleWorldCell(SEED, 0, 0);
  assert.ok(openCell);
  const open = sampleHeightfieldCollision(SEED, 0.5, 0.5);
  assert.equal(open.insideWorld, true);
  assert.equal(open.blocked, false);
  assert.equal(open.groundY, openCell.height);

  let blockerCell = null;
  for (let z = -60; z < 60 && !blockerCell; z += 1) {
    for (let x = -60; x < 60; x += 1) {
      const candidate = sampleWorldCell(SEED, x, z);
      if (candidate?.blocker) {
        blockerCell = candidate;
        break;
      }
    }
  }
  assert.ok(blockerCell, "fixture seed should contain at least one deterministic blocker");
  const blocked = sampleHeightfieldCollision(SEED, blockerCell.x + 0.5, blockerCell.z + 0.5);
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.blocker, blockerCell.blocker);

  const gate = LANDMARKS.find((landmark) => landmark.id === "weeping-gate");
  assert.ok(gate);
  const gatePillar = sampleHeightfieldCollision(SEED, gate.anchor.x - 3 + 0.5, gate.anchor.z + 0.5);
  assert.equal(gatePillar.blocker, "landmark");
  const gateOpening = sampleHeightfieldCollision(SEED, gate.anchor.x + 0.5, gate.anchor.z + 0.5);
  assert.equal(gateOpening.blocked, false);

  const edge = sampleHeightfieldCollision(SEED, -10_000, 0);
  assert.equal(edge.blocker, "world-edge");
  assert.equal(edge.blocked, true);

  const moved = resolveHeightfieldMove(
    SEED,
    { x: 0.5, y: open.groundY, z: 0.5 },
    { x: 0.6, z: 0.6 },
  );
  assert.equal(moved.reason, "ok");
  assert.equal(moved.moved, true);
  const rejected = resolveHeightfieldMove(
    SEED,
    { x: 0.5, y: open.groundY, z: 0.5 },
    { x: blockerCell.x + 0.5, z: blockerCell.z + 0.5 },
    { maxStepUp: 100, maxDrop: 100 },
  );
  assert.equal(rejected.reason, "blocker");
  assert.equal(rejected.moved, false);
});
