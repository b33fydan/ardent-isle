// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  CHUNK_SIZE,
  LANDMARKS,
  WORLD_CHUNKS_PER_AXIS,
  WorldStateStore,
  chunkKey,
  enumerateWorldChunks,
  generateChunk,
  getChunkCell,
  getInteriorCells,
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

test("finite world is 15x15 chunks and negative coordinates map without drift", () => {
  const chunks = enumerateWorldChunks();
  assert.equal(chunks.length, WORLD_CHUNKS_PER_AXIS ** 2);
  assert.deepEqual(worldToChunk(-1, -1), { x: -1, z: -1 });
  assert.deepEqual(worldToLocal(-1, -1), { x: CHUNK_SIZE - 1, z: CHUNK_SIZE - 1 });
  assert.equal(new Set(chunks.map(chunkKey)).size, chunks.length);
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
