// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { LANDMARKS, isPathCell } from "../src/world/index.ts";

const PLAYER_RADIUS = 0.32;

function distanceFromUnitCellToSpawnGateCenterline(worldX: number, worldZ: number): number {
  const xMin = worldX;
  const xMax = worldX + 1;
  const zMin = worldZ;
  const zMax = worldZ + 1;
  const axisGap = xMax < zMin
    ? zMin - xMax
    : zMax < xMin
      ? xMin - zMax
      : 0;
  return axisGap / Math.SQRT2;
}

test("Weeping Gate ground course preserves a clear marked centerline", () => {
  const gate = LANDMARKS.find((landmark) => landmark.id === "weeping-gate");
  assert.ok(gate);

  const keys = gate.blocks.map((block) => `${block.dx}:${block.dy}:${block.dz}`);
  assert.equal(gate.blocks.length, 60);
  assert.equal(new Set(keys).size, gate.blocks.length, "Gate voxel coordinates must stay unique");
  assert.equal(
    createHash("sha256")
      .update(JSON.stringify(gate.blocks.map(({ dx, dy, dz, solid }) => [dx, dy, dz, solid])))
      .digest("hex"),
    "347963691c058707be88e8459de1f5010923a0a2dcc3fcdfe9fc4303e6e86e9d",
    "the one-stone clearance repair may not reshape the Gate",
  );

  const groundCourse = gate.blocks.filter((block) => block.dy === 0 && block.solid);
  assert.equal(groundCourse.length, 16);
  assert.equal(
    createHash("sha256")
      .update(JSON.stringify(groundCourse.map(({ dx, dy, dz, solid }) => [dx, dy, dz, solid])))
      .digest("hex"),
    "bee0f7cb4a14955fa0af2f6fd9d1ef5d64972f92b18ffc50a3056348be3ff54e",
  );

  for (const block of groundCourse) {
    const worldX = gate.anchor.x + block.dx;
    const worldZ = gate.anchor.z + block.dz;
    const intentionalPierOutsideOpening = block.dz <= 0 && Math.abs(block.dx) >= 3;
    const conflictsWithMarkedPath = isPathCell(worldX, worldZ);
    const conflictsWithDirectPlayerCorridor =
      distanceFromUnitCellToSpawnGateCenterline(worldX, worldZ) <= PLAYER_RADIUS;

    assert.ok(
      (!conflictsWithMarkedPath && !conflictsWithDirectPlayerCorridor) || intentionalPierOutsideOpening,
      `solid Gate ground block ${block.dx},${block.dz} may not contradict the marked centerline`,
    );

    if (block.dz >= 3) {
      assert.equal(conflictsWithMarkedPath, false, `processional stone ${block.dx},${block.dz} overlaps path`);
      assert.equal(
        conflictsWithDirectPlayerCorridor,
        false,
        `processional stone ${block.dx},${block.dz} overlaps the 0.32-radius hold-only corridor`,
      );
    }
  }

  assert.equal(keys.includes("3:0:3"), false, "the centerline blocker must not return");
  assert.equal(keys.includes("5:0:3"), true, "the right processional stone stays visible off-path");
});
