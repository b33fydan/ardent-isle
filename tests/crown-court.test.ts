// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { sampleHeightfieldCollision } from "../src/collision/index.ts";
import {
  DEFAULT_WORLD_SEED,
  LANDMARKS,
  generateChunk,
  isPathCell,
  landmarkBaseY,
  sampleWorldCell,
} from "../src/world/index.ts";

const SEED = "world-foundation-smoke";

test("Cinder Crown processional court preserves supports and a raised walkable causeway", () => {
  const crown = LANDMARKS.find((landmark) => landmark.id === "cinder-crown");
  assert.ok(crown);
  const shape = JSON.stringify(crown.blocks.map(({ dx, dy, dz, solid }) => [dx, dy, dz, solid]));
  assert.equal(crown.blocks.length, 304);
  assert.equal(
    createHash("sha256").update(shape).digest("hex"),
    "6bfdc11c22692e16af64a6d6f0a1a65fa7b78c7016ae8747ac0bbbe878cbc81a",
    "only the pinned upper-court sightline repair may alter Crown topology",
  );

  const baseY = landmarkBaseY(SEED, crown);
  const solidBaseColumns = new Set(
    crown.blocks
      .filter((block) => block.dy === 0 && block.solid)
      .map((block) => `${block.dx}:${block.dz}`),
  );
  const footprint: Array<readonly [number, number, number]> = [];
  const tierCounts = new Map<number, number>();

  for (let dz = crown.footprint.minZ; dz <= crown.footprint.maxZ; dz += 1) {
    for (let dx = crown.footprint.minX; dx <= crown.footprint.maxX; dx += 1) {
      const worldX = crown.anchor.x + dx;
      const worldZ = crown.anchor.z + dz;
      const cell = sampleWorldCell(SEED, worldX, worldZ);
      assert.ok(cell);
      const offset = cell.height - baseY;
      footprint.push([dx, dz, offset]);
      tierCounts.set(offset, (tierCounts.get(offset) ?? 0) + 1);

      if (isPathCell(worldX, worldZ) || solidBaseColumns.has(`${dx}:${dz}`)) {
        assert.equal(cell.height, baseY, `raised Crown column ${dx},${dz} may not be lowered`);
      }

      const currentCollision = sampleHeightfieldCollision(SEED, worldX + 0.5, worldZ + 0.5);
      for (const [offsetX, offsetZ] of [[1, 0], [0, 1]] as const) {
        const neighborX = worldX + offsetX;
        const neighborZ = worldZ + offsetZ;
        if (
          neighborX > crown.anchor.x + crown.footprint.maxX ||
          neighborZ > crown.anchor.z + crown.footprint.maxZ
        ) {
          continue;
        }
        const neighborCollision = sampleHeightfieldCollision(SEED, neighborX + 0.5, neighborZ + 0.5);
        if (currentCollision.blocked || neighborCollision.blocked) continue;
        assert.ok(
          Math.abs(currentCollision.groundY - neighborCollision.groundY) <= 1,
          `walkable Crown adjacency ${worldX},${worldZ} to ${neighborX},${neighborZ} exceeds one voxel`,
        );
      }
    }
  }

  assert.deepEqual(Object.fromEntries([...tierCounts.entries()].sort(([a], [b]) => b - a)), {
    "0": 162,
    "-1": 22,
    "-2": 11,
  });
  assert.equal(
    createHash("sha256").update(JSON.stringify(footprint)).digest("hex"),
    "830ae59426f6503bfb8126c13c580d1551e06cb9f9aff9ee31d5d4073e79d3ab",
    "the two-tier court footprint must remain stable",
  );

  for (let z = crown.anchor.z + crown.footprint.minZ; z <= crown.anchor.z + crown.footprint.maxZ; z += 1) {
    for (let x = crown.anchor.x + crown.footprint.minX; x <= crown.anchor.x + crown.footprint.maxX; x += 1) {
      if (!isPathCell(x, z)) continue;
      const collision = sampleHeightfieldCollision(SEED, x + 0.5, z + 0.5);
      assert.equal(collision.groundY, baseY, `Crown causeway ${x},${z} must stay raised`);
      assert.equal(collision.blocked, false, `Crown causeway ${x},${z} must stay walkable`);
    }
  }

  const touchedChunks = [
    { x: -4, z: -3 },
    { x: -3, z: -3 },
    { x: -4, z: -2 },
    { x: -3, z: -2 },
  ] as const;
  const forward = touchedChunks.map((coord) => JSON.stringify(generateChunk(SEED, coord)));
  const reverse = [...touchedChunks].reverse().map((coord) => JSON.stringify(generateChunk(SEED, coord))).reverse();
  assert.deepEqual(reverse, forward, "Crown court chunks must not depend on request order");
});

test("Cinder Crown upper-court sightline repair stays exact and Crown-local", () => {
  const crown = LANDMARKS.find((landmark) => landmark.id === "cinder-crown");
  const gate = LANDMARKS.find((landmark) => landmark.id === "weeping-gate");
  const bell = LANDMARKS.find((landmark) => landmark.id === "hollow-bell");
  assert.ok(crown);
  assert.ok(gate);
  assert.ok(bell);

  assert.deepEqual(
    crown.blocks.filter((block) => block.dx === -4 && block.dz === -4),
    [],
    "the six-voxel rear-tooth column must be a complete notch with no unsupported cap",
  );
  assert.deepEqual(
    crown.blocks.filter((block) => block.dx === 0 && block.dz === -2),
    [],
    "the old ray-aligned signal column must stay empty",
  );
  assert.deepEqual(
    crown.blocks
      .filter((block) => block.dx === 2 && block.dz === -2)
      .map(({ dy, material, solid }) => [dy, material, solid]),
    [
      [3, "ember", false],
      [5, "ember", false],
      [7, "ember", false],
      [9, "ember", false],
    ],
    "the four-part broken signal must move intact by exactly two cells",
  );
  assert.equal(
    new Set(crown.blocks.map((block) => `${block.dx}:${block.dy}:${block.dz}`)).size,
    crown.blocks.length,
    "the offset signal may not overlap another Crown voxel",
  );

  const fullShapeDigest = (blocks: typeof crown.blocks): string => createHash("sha256")
    .update(JSON.stringify(blocks.map(({ dx, dy, dz, material, solid }) => [dx, dy, dz, material, solid])))
    .digest("hex");
  assert.equal(
    fullShapeDigest(gate.blocks),
    "18e7d68ab66d526a6f07c757c48a4a64e306fad2785939f7e9255460d8dcf3d8",
    "the Gate remains byte-for-byte authored as before the Crown repair",
  );
  assert.equal(
    fullShapeDigest(bell.blocks),
    "a8a5dfbec80dbaeeff25a9fcca1c16eec50436834a7c89b61bbd762e156b3633",
    "the Bell remains byte-for-byte authored as before the Crown repair",
  );
  assert.equal(sampleWorldCell(DEFAULT_WORLD_SEED, -24, -29)?.blocker, "tree");
  assert.equal(sampleWorldCell(DEFAULT_WORLD_SEED, -30, -34)?.blocker, "tree");
  assert.deepEqual(sampleWorldCell(DEFAULT_WORLD_SEED, 0, 0), {
    x: 0,
    z: 0,
    height: 5,
    surface: "path",
    surfaceRegion: "meadow",
    path: true,
    blocker: null,
    landmarkId: null,
  });
});
