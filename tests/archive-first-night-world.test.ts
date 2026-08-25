// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { sampleHeightfieldCollision } from "../src/collision/index.ts";
import {
  ARCHIVE_FIRST_NIGHT_CANONICAL_DIGEST_RECORD,
  ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
  ARCHIVE_THRESHOLD_BUILD_CELLS,
  ARCHIVE_THRESHOLD_CANONICAL_DEFINITION,
  ARCHIVE_THRESHOLD_DEFINITION,
  ARCHIVE_THRESHOLD_DEFINITION_DIGEST,
  FIRST_NIGHT_CANONICAL_DEFINITION,
  FIRST_NIGHT_DEFINITION,
  FIRST_NIGHT_DEFINITION_DIGEST,
  WARD_EMBER_CANONICAL_DEFINITION,
  WARD_EMBER_DEFINITION,
  WARD_EMBER_DEFINITION_DIGEST,
  containsPointInArchiveThreshold,
  containsPointInFirstNightEntry,
  getArchiveFirstNightDefinitionOwner,
  getArchiveFirstNightDefinitionsForChunk,
  getGroundingBeaconPositionForCell,
  isArchiveThresholdBuildCell,
} from "../src/world/archiveFirstNight.ts";
import { DEFAULT_WORLD_SEED } from "../src/world/constants.ts";
import { worldToChunk } from "../src/world/coords.ts";
import { sampleWorldCell } from "../src/world/generator.ts";

const WARD_JSON = "{\"id\":\"cinder-court:ward-ember\",\"title\":\"Ward Ember\",\"ownerChunk\":{\"x\":-3,\"z\":-3},\"unlockEncounter\":{\"id\":\"cinder-court\",\"digest\":\"cinder-court-v1:a015d63f\"},\"supportCell\":{\"x\":-31,\"z\":-29},\"position\":{\"x\":-30.5,\"y\":8.55,\"z\":-28.5},\"interactRadius\":1.25}";
const THRESHOLD_JSON = "{\"id\":\"archive-threshold\",\"title\":\"The Archive Threshold\",\"ownerChunk\":{\"x\":0,\"z\":0},\"arrival\":{\"x\":0.5,\"y\":5,\"z\":0.5},\"thresholdVolume\":{\"min\":{\"x\":-1,\"y\":4.5,\"z\":-1},\"max\":{\"x\":3,\"y\":7,\"z\":6}},\"nightReset\":{\"x\":0.5,\"y\":5,\"z\":2.5},\"buildZone\":{\"minCell\":{\"x\":0,\"z\":3},\"maxCell\":{\"x\":2,\"z\":5},\"groundY\":5},\"beacon\":{\"id\":\"archive-threshold:grounding-beacon\",\"title\":\"Grounding Beacon\",\"interactRadius\":1.6,\"minimumPlayerClearance\":0.7,\"pulseRadius\":2.75}}";
const FIRST_NIGHT_JSON = "{\"id\":\"archive-threshold:first-night\",\"title\":\"The First Night\",\"ownerChunk\":{\"x\":0,\"z\":0},\"entryVolume\":{\"min\":{\"x\":-0.5,\"y\":4.5,\"z\":2.5},\"max\":{\"x\":3,\"y\":7,\"z\":6}},\"floorY\":5,\"bodyCenterBounds\":{\"min\":{\"x\":-0.66,\"z\":2.34},\"max\":{\"x\":2.66,\"z\":9.66}},\"floorCells\":[{\"x\":-1,\"z\":2},{\"x\":0,\"z\":2},{\"x\":1,\"z\":2},{\"x\":2,\"z\":2},{\"x\":-1,\"z\":3},{\"x\":0,\"z\":3},{\"x\":1,\"z\":3},{\"x\":2,\"z\":3},{\"x\":-1,\"z\":4},{\"x\":0,\"z\":4},{\"x\":1,\"z\":4},{\"x\":2,\"z\":4},{\"x\":-1,\"z\":5},{\"x\":0,\"z\":5},{\"x\":1,\"z\":5},{\"x\":2,\"z\":5},{\"x\":-1,\"z\":6},{\"x\":0,\"z\":6},{\"x\":1,\"z\":6},{\"x\":2,\"z\":6},{\"x\":-1,\"z\":7},{\"x\":0,\"z\":7},{\"x\":1,\"z\":7},{\"x\":2,\"z\":7},{\"x\":-1,\"z\":8},{\"x\":0,\"z\":8},{\"x\":1,\"z\":8},{\"x\":2,\"z\":8},{\"x\":-1,\"z\":9},{\"x\":0,\"z\":9},{\"x\":1,\"z\":9},{\"x\":2,\"z\":9}],\"reset\":{\"x\":0.5,\"y\":5,\"z\":2.5},\"enemy\":{\"id\":\"archive-threshold:ash-prowler\",\"spawn\":{\"x\":1.5,\"y\":5,\"z\":9.5},\"facing\":{\"x\":0,\"z\":-1},\"aggro\":{\"enter\":5.25,\"retain\":6.25},\"attack\":{\"acquire\":1.55,\"hit\":1.25,\"cancelBeyond\":1.85},\"grappleSocketHeight\":null}}";

function assertPlainFrozenJson(value) {
  const seen = new Set();
  const walk = (entry) => {
    if (entry === null || typeof entry !== "object" || seen.has(entry)) return;
    seen.add(entry);
    assert.ok(Array.isArray(entry) || Object.getPrototypeOf(entry) === Object.prototype);
    assert.ok(Object.isFrozen(entry));
    for (const child of Object.values(entry)) {
      assert.notEqual(typeof child, "function");
      walk(child);
    }
  };
  walk(value);
  assert.deepEqual(JSON.parse(JSON.stringify(value)), value);
}

test("Slice 3A authored facts preserve exact canonical JSON and all four pinned digests", () => {
  assert.equal(JSON.stringify(WARD_EMBER_CANONICAL_DEFINITION), WARD_JSON);
  assert.equal(JSON.stringify(ARCHIVE_THRESHOLD_CANONICAL_DEFINITION), THRESHOLD_JSON);
  assert.equal(JSON.stringify(FIRST_NIGHT_CANONICAL_DEFINITION), FIRST_NIGHT_JSON);
  assert.equal(WARD_EMBER_DEFINITION_DIGEST, "ward-ember-v1:937a1eaf");
  assert.equal(ARCHIVE_THRESHOLD_DEFINITION_DIGEST, "archive-threshold-v1:7e16907b");
  assert.equal(FIRST_NIGHT_DEFINITION_DIGEST, "first-night-v1:1df916ed");
  assert.equal(ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST, "archive-first-night-v1:cc69ab3d");
  assert.deepEqual(ARCHIVE_FIRST_NIGHT_CANONICAL_DIGEST_RECORD, {
    wardEmberDigest: "ward-ember-v1:937a1eaf",
    archiveThresholdDigest: "archive-threshold-v1:7e16907b",
    firstNightDigest: "first-night-v1:1df916ed",
  });
  for (const definition of [WARD_EMBER_DEFINITION, ARCHIVE_THRESHOLD_DEFINITION, FIRST_NIGHT_DEFINITION]) {
    assertPlainFrozenJson(definition);
    assert.equal("terrainCells" in definition, false);
  }
});

test("each definition has one coordinate-pure owner independent of lookup order", () => {
  const coords = [{ x: 0, z: 0 }, { x: -3, z: -3 }, { x: -1, z: 0 }, { x: 1, z: 0 }];
  const forward = new Map(coords.map((coord) => [`${coord.x}:${coord.z}`, JSON.stringify(getArchiveFirstNightDefinitionsForChunk(coord))]));
  const reverse = new Map([...coords].reverse().map((coord) => [`${coord.x}:${coord.z}`, JSON.stringify(getArchiveFirstNightDefinitionsForChunk(coord))]));
  assert.deepEqual(reverse, forward);
  assert.deepEqual(getArchiveFirstNightDefinitionsForChunk({ x: -3, z: -3 }).wardEmbers, [WARD_EMBER_DEFINITION]);
  assert.deepEqual(getArchiveFirstNightDefinitionsForChunk({ x: 0, z: 0 }).archiveThresholds, [ARCHIVE_THRESHOLD_DEFINITION]);
  assert.deepEqual(getArchiveFirstNightDefinitionsForChunk({ x: 0, z: 0 }).firstNights, [FIRST_NIGHT_DEFINITION]);
  assert.equal(getArchiveFirstNightDefinitionsForChunk({ x: -1, z: 0 }).firstNights.length, 0);
  assert.deepEqual(getArchiveFirstNightDefinitionOwner(WARD_EMBER_DEFINITION.id), { x: -3, z: -3 });
  assert.deepEqual(getArchiveFirstNightDefinitionOwner(ARCHIVE_THRESHOLD_DEFINITION.id), { x: 0, z: 0 });
  assert.deepEqual(getArchiveFirstNightDefinitionOwner(FIRST_NIGHT_DEFINITION.id), { x: 0, z: 0 });
  assert.equal(getArchiveFirstNightDefinitionOwner("unknown"), null);
  assert.deepEqual(worldToChunk(-31, -29), WARD_EMBER_DEFINITION.ownerChunk);
});

test("the nine deterministic build cells and cell-center helper are exact", () => {
  assert.deepEqual(ARCHIVE_THRESHOLD_BUILD_CELLS, [
    { x: 0, z: 3 }, { x: 1, z: 3 }, { x: 2, z: 3 },
    { x: 0, z: 4 }, { x: 1, z: 4 }, { x: 2, z: 4 },
    { x: 0, z: 5 }, { x: 1, z: 5 }, { x: 2, z: 5 },
  ]);
  for (const buildCell of ARCHIVE_THRESHOLD_BUILD_CELLS) {
    assert.equal(isArchiveThresholdBuildCell(buildCell), true);
    assert.deepEqual(getGroundingBeaconPositionForCell(buildCell), {
      x: buildCell.x + 0.5,
      y: 5,
      z: buildCell.z + 0.5,
    });
  }
  assert.equal(isArchiveThresholdBuildCell({ x: 0.5, z: 3 }), false);
  assert.equal(isArchiveThresholdBuildCell({ x: -1, z: 3 }), false);
  assert.equal(isArchiveThresholdBuildCell({ x: 2, z: 6 }), false);
  assert.throws(() => getGroundingBeaconPositionForCell({ x: 3, z: 5 }), /outside/);
});

test("half-open Threshold and First Night volumes include intended boundaries only", () => {
  assert.equal(containsPointInArchiveThreshold({ x: -1, y: 4.5, z: -1 }), true);
  assert.equal(containsPointInArchiveThreshold({ x: 3, y: 5, z: 3 }), false);
  assert.equal(containsPointInArchiveThreshold({ x: 0.5, y: 7, z: 0.5 }), false);
  for (const buildCell of ARCHIVE_THRESHOLD_BUILD_CELLS) {
    assert.equal(containsPointInFirstNightEntry(getGroundingBeaconPositionForCell(buildCell)), true);
  }
  assert.equal(containsPointInFirstNightEntry({ x: 3, y: 5, z: 5.5 }), false);
  assert.equal(containsPointInFirstNightEntry({ x: 0.5, y: 5, z: 6 }), false);
});

test("pickup, Threshold, build zone, reset, and First Night support remain clear with zero terrain delta", () => {
  const supportCells = [
    WARD_EMBER_DEFINITION.supportCell,
    ...ARCHIVE_THRESHOLD_BUILD_CELLS,
    ...FIRST_NIGHT_DEFINITION.floorCells,
  ];
  const before = supportCells.map(({ x, z }) => sampleWorldCell(DEFAULT_WORLD_SEED, x, z));
  getArchiveFirstNightDefinitionsForChunk({ x: -3, z: -3 });
  getArchiveFirstNightDefinitionsForChunk({ x: 0, z: 0 });
  const after = supportCells.map(({ x, z }) => sampleWorldCell(DEFAULT_WORLD_SEED, x, z));
  assert.deepEqual(after, before);
  assert.equal(sampleWorldCell(DEFAULT_WORLD_SEED, -31, -29)?.height, 8);

  for (const buildCell of ARCHIVE_THRESHOLD_BUILD_CELLS) {
    const world = sampleWorldCell(DEFAULT_WORLD_SEED, buildCell.x, buildCell.z);
    assert.equal(world?.height, 5);
    assert.equal(world?.path, false);
    assert.equal(world?.blocker, null);
    assert.equal(world?.landmarkId, null);
    assert.deepEqual(worldToChunk(buildCell.x, buildCell.z), { x: 0, z: 0 });
  }

  const probes = [[0, 0], [0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]];
  for (const floorCell of FIRST_NIGHT_DEFINITION.floorCells) {
    const world = sampleWorldCell(DEFAULT_WORLD_SEED, floorCell.x, floorCell.z);
    assert.equal(world?.height, 5);
    for (const [dx, dz] of probes) {
      const collision = sampleHeightfieldCollision(
        DEFAULT_WORLD_SEED,
        floorCell.x + 0.5 + dx,
        floorCell.z + 0.5 + dz,
      );
      assert.equal(collision.groundY, 5);
      assert.equal(collision.blocked, false);
    }
  }
  assert.deepEqual(worldToChunk(-1, 2), { x: -1, z: 0 });
  assert.deepEqual(worldToChunk(0, 2), { x: 0, z: 0 });
  assert.equal(FIRST_NIGHT_DEFINITION.floorCells.filter(({ x }) => x === -1).length, 8);

  for (const position of [
    ARCHIVE_THRESHOLD_DEFINITION.arrival,
    ARCHIVE_THRESHOLD_DEFINITION.nightReset,
    FIRST_NIGHT_DEFINITION.reset,
    FIRST_NIGHT_DEFINITION.enemy.spawn,
  ]) {
    const collision = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, position.x, position.z);
    assert.equal(collision.groundY, 5);
    assert.equal(collision.blocked, false);
  }
});
