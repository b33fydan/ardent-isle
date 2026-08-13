// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { sampleHeightfieldCollision } from "../src/collision/index.ts";
import { testGrappleLineOfSight } from "../src/grapple/index.ts";
import {
  CINDER_COURT_APPROACH,
  CINDER_ROAD_ENCOUNTER,
  CINDER_ROAD_ENCOUNTER_CANONICAL,
  CINDER_ROAD_ENCOUNTER_DIGEST,
  containsPointInEncounterBodyBounds,
  containsPointInEncounterEntryVolume,
  getEncounterDefinitionsForChunk,
} from "../src/world/cinderRoadEncounter.ts";
import {
  DEFAULT_WORLD_SEED,
  sampleVoxel,
  sampleWorldCell,
  worldToChunk,
} from "../src/world/index.ts";

const CANONICAL_JSON = "{\"id\":\"cinder-court\",\"title\":\"The Unanswered Court\",\"ownerChunk\":{\"x\":-3,\"z\":-3},\"entryVolume\":{\"min\":{\"x\":-32.5,\"y\":7.5,\"z\":-25.85},\"max\":{\"x\":-30.5,\"y\":10.5,\"z\":-25.35}},\"floorY\":8,\"bodyCenterBounds\":{\"min\":{\"x\":-32.66,\"z\":-28.66},\"max\":{\"x\":-29.34,\"z\":-25.34}},\"floorCells\":[{\"x\":-33,\"z\":-29},{\"x\":-32,\"z\":-29},{\"x\":-31,\"z\":-29},{\"x\":-30,\"z\":-29},{\"x\":-33,\"z\":-28},{\"x\":-32,\"z\":-28},{\"x\":-31,\"z\":-28},{\"x\":-30,\"z\":-28},{\"x\":-33,\"z\":-27},{\"x\":-32,\"z\":-27},{\"x\":-31,\"z\":-27},{\"x\":-30,\"z\":-27},{\"x\":-33,\"z\":-26},{\"x\":-32,\"z\":-26},{\"x\":-31,\"z\":-26},{\"x\":-30,\"z\":-26}],\"reset\":{\"x\":-31.5,\"y\":8,\"z\":-25.5},\"enemy\":{\"id\":\"cinder-court:watcher\",\"spawn\":{\"x\":-31.5,\"y\":8,\"z\":-28.5},\"facing\":{\"x\":0,\"z\":1},\"aggro\":{\"enter\":5.25,\"retain\":6.25},\"attack\":{\"acquire\":1.55,\"hit\":1.25,\"cancelBeyond\":1.85},\"grappleSocketHeight\":1.35}}";

test("Cinder Court canonical facts, digest, JSON safety, and half-open volumes are exact", () => {
  assert.equal(JSON.stringify(CINDER_ROAD_ENCOUNTER_CANONICAL), CANONICAL_JSON);
  assert.equal(CINDER_ROAD_ENCOUNTER_DIGEST, "cinder-court-v1:a015d63f");
  assert.equal(CINDER_ROAD_ENCOUNTER.digest, CINDER_ROAD_ENCOUNTER_DIGEST);
  assert.deepEqual(
    JSON.parse(JSON.stringify(CINDER_ROAD_ENCOUNTER)),
    CINDER_ROAD_ENCOUNTER,
  );
  assert.ok(Object.isFrozen(CINDER_ROAD_ENCOUNTER));
  assert.ok(Object.isFrozen(CINDER_ROAD_ENCOUNTER.floorCells));
  assert.ok(Object.isFrozen(CINDER_ROAD_ENCOUNTER.enemy.attack));

  assert.equal(containsPointInEncounterEntryVolume({ x: -31.5, y: 8, z: -25.5 }), true);
  assert.equal(containsPointInEncounterEntryVolume({ x: -32.5, y: 7.5, z: -25.85 }), true);
  assert.equal(containsPointInEncounterEntryVolume({ x: -30.5, y: 8, z: -25.5 }), false);
  assert.equal(containsPointInEncounterEntryVolume({ x: -31.5, y: 10.5, z: -25.5 }), false);
  assert.equal(containsPointInEncounterBodyBounds({ x: -32.66, z: -28.66 }), true);
  assert.equal(containsPointInEncounterBodyBounds({ x: -29.34, z: -27 }), false);
  assert.equal(containsPointInEncounterBodyBounds({ x: -31, z: -25.34 }), false);
});

test("the encounter has one stable owner independent of query order", () => {
  const coords = [
    { x: -3, z: -3 },
    { x: -3, z: -2 },
    { x: -2, z: -3 },
    { x: -4, z: -3 },
  ] as const;
  const describe = (coord) => JSON.stringify(getEncounterDefinitionsForChunk(coord));
  const forward = new Map(coords.map((coord) => [`${coord.x}:${coord.z}`, describe(coord)]));
  const reverse = new Map([...coords].reverse().map((coord) => [`${coord.x}:${coord.z}`, describe(coord)]));
  assert.deepEqual(reverse, forward);
  assert.equal(getEncounterDefinitionsForChunk(coords[0]).length, 1);
  assert.ok(coords.slice(1).every((coord) => getEncounterDefinitionsForChunk(coord).length === 0));
  assert.deepEqual(worldToChunk(
    Math.floor(CINDER_ROAD_ENCOUNTER.enemy.spawn.x),
    Math.floor(CINDER_ROAD_ENCOUNTER.enemy.spawn.z),
  ), CINDER_ROAD_ENCOUNTER.ownerChunk);
});

test("all sixteen court cells remain the existing clear height-eight floor with zero terrain delta", () => {
  const before = CINDER_ROAD_ENCOUNTER.floorCells.map(({ x, z }) => sampleWorldCell(
    DEFAULT_WORLD_SEED,
    x,
    z,
  ));
  getEncounterDefinitionsForChunk(CINDER_ROAD_ENCOUNTER.ownerChunk);
  const after = CINDER_ROAD_ENCOUNTER.floorCells.map(({ x, z }) => sampleWorldCell(
    DEFAULT_WORLD_SEED,
    x,
    z,
  ));
  assert.equal(CINDER_ROAD_ENCOUNTER.floorCells.length, 16);
  assert.deepEqual(after, before);
  for (const cell of CINDER_ROAD_ENCOUNTER.floorCells) {
    const world = sampleWorldCell(DEFAULT_WORLD_SEED, cell.x, cell.z);
    const collision = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, cell.x + 0.5, cell.z + 0.5);
    assert.equal(world?.height, 8);
    assert.equal(collision.groundY, 8);
    assert.equal(collision.blocked, false);
    for (const [dx, dz] of [[0, 0], [0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]]) {
      const radius = sampleHeightfieldCollision(
        DEFAULT_WORLD_SEED,
        cell.x + 0.5 + dx,
        cell.z + 0.5 + dz,
      );
      assert.equal(radius.groundY, 8);
      assert.equal(radius.blocked, false);
    }
  }
  assert.equal("terrainCells" in CINDER_ROAD_ENCOUNTER, false);
});

test("the pinned far-pad approach is supported, marked, step-bounded, in range, and LOS-clear", () => {
  let previous = null;
  for (const point of CINDER_COURT_APPROACH) {
    const cell = sampleWorldCell(DEFAULT_WORLD_SEED, Math.floor(point.x), Math.floor(point.z));
    const collision = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, point.x, point.z);
    assert.ok(cell);
    assert.equal(cell.path, true);
    assert.equal(collision.blocked, false);
    assert.equal(collision.groundY, point.y);
    if (previous) assert.ok(Math.abs(point.y - previous.y) <= 1);
    previous = point;
  }

  const chest = {
    x: CINDER_ROAD_ENCOUNTER.reset.x,
    y: CINDER_ROAD_ENCOUNTER.reset.y + 1.1,
    z: CINDER_ROAD_ENCOUNTER.reset.z,
  };
  const socket = {
    x: CINDER_ROAD_ENCOUNTER.enemy.spawn.x,
    y: CINDER_ROAD_ENCOUNTER.enemy.spawn.y + CINDER_ROAD_ENCOUNTER.enemy.grappleSocketHeight,
    z: CINDER_ROAD_ENCOUNTER.enemy.spawn.z,
  };
  assert.ok(Math.hypot(socket.x - chest.x, socket.z - chest.z) <= 7);
  assert.deepEqual(testGrappleLineOfSight(chest, socket, {
    isSolidVoxel: (x, y, z) => sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)?.solid === true,
  }), { clear: true, sampleCount: 10, blockedVoxel: null });
});
