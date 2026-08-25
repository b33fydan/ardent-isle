// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { MeshBasicMaterial, Object3D } from "three";

import { inspectResidentArchiveFirstNightDefinition } from "../src/app/ArchiveFirstNightResidentEvidence.ts";
import { inspectResidentEncounters } from "../src/app/EncounterResidentEvidence.ts";
import { WorldView } from "../src/app/WorldView.ts";
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  CINDER_ROAD_ENCOUNTER,
  DEFAULT_WORLD_SEED,
  FIRST_NIGHT_DEFINITION,
  WARD_EMBER_DEFINITION,
  generateChunk,
} from "../src/world/index.ts";

class WorkerStub {
  onmessage = null;
  onerror = null;
  postMessage(): void {}
  terminate(): void {}
}

function containsThreeObject(value, seen = new Set()) {
  if (value instanceof Object3D) return true;
  if (value === null || typeof value !== "object" || seen.has(value)) return false;
  seen.add(value);
  return Object.values(value).some((child) => containsThreeObject(child, seen));
}

async function buildRealWorkerPayloads() {
  const originalSelf = globalThis.self;
  const hadSelf = "self" in globalThis;
  const payloads = [];
  const workerScope = {
    onmessage: null,
    postMessage(payload) {
      payloads.push(payload);
    },
  };
  globalThis.self = workerScope;
  try {
    await import(`../src/app/chunk.worker.ts?archive-residency=${Date.now()}`);
    assert.equal(typeof workerScope.onmessage, "function");
    workerScope.onmessage({
      data: { id: 1, seed: DEFAULT_WORLD_SEED, coord: { x: -3, z: -3 } },
    });
    workerScope.onmessage({
      data: { id: 2, seed: DEFAULT_WORLD_SEED, coord: { x: 0, z: 0 } },
    });
  } finally {
    if (hadSelf) globalThis.self = originalSelf;
    else delete globalThis.self;
  }
  return payloads;
}

function inspectArchive(world, expected) {
  return inspectResidentArchiveFirstNightDefinition(
    world.getResidentArchiveFirstNightEvidence(),
    world.getStats().residentKeys,
    expected,
  );
}

test("archive facts survive generation, real worker payload, commit, unload, and reload as unique defensive evidence", async () => {
  const cinderChunk = generateChunk(DEFAULT_WORLD_SEED, { x: -3, z: -3 }, 1);
  const archiveChunk = generateChunk(DEFAULT_WORLD_SEED, { x: 0, z: 0 }, 1);
  assert.deepEqual(cinderChunk.archiveFirstNightDefinitions, [WARD_EMBER_DEFINITION]);
  assert.deepEqual(archiveChunk.archiveFirstNightDefinitions, [
    ARCHIVE_THRESHOLD_DEFINITION,
    FIRST_NIGHT_DEFINITION,
  ]);
  assert.deepEqual(cinderChunk.encounters.map(({ id }) => id), [CINDER_ROAD_ENCOUNTER.id]);
  assert.deepEqual(archiveChunk.encounters.map(({ id }) => id), [FIRST_NIGHT_DEFINITION.id]);
  assert.equal(Object.isFrozen(cinderChunk.archiveFirstNightDefinitions), true);
  assert.equal(Object.isFrozen(archiveChunk.archiveFirstNightDefinitions), true);

  const payloads = await buildRealWorkerPayloads();
  assert.equal(payloads.length, 2);
  const cinderPayload = payloads.find(({ key }) => key === "-3:-3");
  const archivePayload = payloads.find(({ key }) => key === "0:0");
  assert.ok(cinderPayload);
  assert.ok(archivePayload);
  assert.deepEqual(cinderPayload.ownedArchiveFirstNightDefinitions.map(({ definition }) => definition), [
    WARD_EMBER_DEFINITION,
  ]);
  assert.deepEqual(archivePayload.ownedArchiveFirstNightDefinitions.map(({ definition }) => definition), [
    ARCHIVE_THRESHOLD_DEFINITION,
    FIRST_NIGHT_DEFINITION,
  ]);
  for (const payload of payloads) {
    for (const record of payload.ownedArchiveFirstNightDefinitions) {
      assert.equal(record.metadataDigest, record.definition.digest);
      assert.equal(containsThreeObject(record), false);
      assert.deepEqual(JSON.parse(JSON.stringify(record)), record);
    }
  }
  assert.deepEqual(cinderPayload.ownedEncounterDefinitions.map(({ definition }) => definition.id), [
    CINDER_ROAD_ENCOUNTER.id,
  ]);
  assert.deepEqual(archivePayload.ownedEncounterDefinitions.map(({ definition }) => definition.id), [
    FIRST_NIGHT_DEFINITION.id,
  ]);

  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView(DEFAULT_WORLD_SEED, material);
  try {
    assert.equal(world.getArchiveFirstNightEvidenceRevision(), 0);
    world.update(-6, -6);
    world.completed.push(cinderPayload, archivePayload);
    world.update(-6, -6);
    world.update(-6, -6);
    assert.equal(world.getArchiveFirstNightEvidenceRevision(), 2);

    const records = world.getResidentArchiveFirstNightEvidence();
    assert.deepEqual(records.map(({ definition }) => definition.id), [
      ARCHIVE_THRESHOLD_DEFINITION.id,
      FIRST_NIGHT_DEFINITION.id,
      WARD_EMBER_DEFINITION.id,
    ]);
    assert.equal(records.filter(({ sourceChunkKey }) => sourceChunkKey === "0:0").length, 2);
    for (const record of records) {
      assert.equal(Object.isFrozen(record), true);
      assert.equal(Object.isFrozen(record.meshOrigin), true);
      assert.equal(Object.isFrozen(record.definition), true);
      assert.equal(containsThreeObject(record), false);
      assert.deepEqual(JSON.parse(JSON.stringify(record)), record);
    }
    for (const expected of [
      WARD_EMBER_DEFINITION,
      ARCHIVE_THRESHOLD_DEFINITION,
      FIRST_NIGHT_DEFINITION,
    ]) {
      const inspected = inspectArchive(world, expected);
      assert.deepEqual(inspected.definition, expected);
      assert.deepEqual(inspected.integrity, {
        inspectedRecordCount: 1,
        duplicateCount: 0,
        missingCount: 0,
        sourceOwnershipMismatchCount: 0,
        definitionMismatchCount: 0,
        metadataDigestMismatchCount: 0,
        geometryDigestMismatchCount: 0,
        transformMismatchCount: 0,
      });
    }

    assert.throws(() => {
      records.find(({ definition }) => definition.id === FIRST_NIGHT_DEFINITION.id)
        .definition.enemy.spawn.x = 999;
    }, TypeError);
    assert.equal(
      world.getResidentArchiveFirstNightEvidence()
        .find(({ definition }) => definition.id === FIRST_NIGHT_DEFINITION.id)
        .definition.enemy.spawn.x,
      FIRST_NIGHT_DEFINITION.enemy.spawn.x,
    );

    const encounterRecords = world.getResidentEncounterEvidence();
    assert.deepEqual(encounterRecords.map(({ definition }) => definition.id), [
      FIRST_NIGHT_DEFINITION.id,
      CINDER_ROAD_ENCOUNTER.id,
    ]);
    const residents = world.getStats().residentKeys;
    const cinder = inspectResidentEncounters(encounterRecords, residents, CINDER_ROAD_ENCOUNTER);
    const firstNight = inspectResidentEncounters(encounterRecords, residents, FIRST_NIGHT_DEFINITION);
    assert.deepEqual(cinder.definition, CINDER_ROAD_ENCOUNTER);
    assert.deepEqual(firstNight.definition, FIRST_NIGHT_DEFINITION);
    assert.equal(cinder.integrity.inspectedRecordCount, 1);
    assert.equal(firstNight.integrity.inspectedRecordCount, 1);

    const loadedRevision = world.getArchiveFirstNightEvidenceRevision();
    world.update(60, 60);
    const unloadedRevision = world.getArchiveFirstNightEvidenceRevision();
    assert.ok(unloadedRevision > loadedRevision);
    assert.deepEqual(world.getResidentArchiveFirstNightEvidence(), []);
    assert.equal(inspectArchive(world, WARD_EMBER_DEFINITION).integrity.missingCount, 0);

    world.update(-6, -6);
    world.completed.push(structuredClone(cinderPayload), structuredClone(archivePayload));
    world.update(-6, -6);
    world.update(-6, -6);
    assert.ok(world.getArchiveFirstNightEvidenceRevision() > unloadedRevision);
    assert.equal(world.getResidentArchiveFirstNightEvidence().length, 3);
    assert.deepEqual(inspectArchive(world, WARD_EMBER_DEFINITION).definition, WARD_EMBER_DEFINITION);
    assert.deepEqual(inspectArchive(world, ARCHIVE_THRESHOLD_DEFINITION).definition, ARCHIVE_THRESHOLD_DEFINITION);
    assert.deepEqual(inspectArchive(world, FIRST_NIGHT_DEFINITION).definition, FIRST_NIGHT_DEFINITION);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test("committed duplicate, digest, owner, definition-owner, geometry, and transform tampering are quarantined by identity", async () => {
  const payloads = await buildRealWorkerPayloads();
  const cinderPayload = payloads.find(({ key }) => key === "-3:-3");
  const archivePayload = payloads.find(({ key }) => key === "0:0");
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView(DEFAULT_WORLD_SEED, material);
  try {
    world.update(-6, -6);
    world.completed.push(cinderPayload, archivePayload);
    world.update(-6, -6);
    world.update(-6, -6);
    const cinderMesh = world.residents.get("-3:-3");
    const archiveMesh = world.residents.get("0:0");
    const wardMetadata = cinderMesh.userData.ownedArchiveFirstNightDefinitions;
    const archiveMetadata = archiveMesh.userData.ownedArchiveFirstNightDefinitions;
    const thresholdMetadata = archiveMetadata.find(({ definition }) => (
      definition.id === ARCHIVE_THRESHOLD_DEFINITION.id
    ));
    const firstNightMetadata = archiveMetadata.find(({ definition }) => (
      definition.id === FIRST_NIGHT_DEFINITION.id
    ));

    wardMetadata.push(structuredClone(wardMetadata[0]));
    const duplicate = inspectArchive(world, WARD_EMBER_DEFINITION);
    assert.equal(duplicate.definition, null);
    assert.equal(duplicate.integrity.duplicateCount, 1);
    wardMetadata.pop();

    thresholdMetadata.metadataDigest = "archive-threshold-v0:tampered";
    const digestTampered = inspectArchive(world, ARCHIVE_THRESHOLD_DEFINITION);
    assert.equal(digestTampered.definition, null);
    assert.equal(digestTampered.integrity.metadataDigestMismatchCount, 1);
    assert.deepEqual(
      inspectArchive(world, FIRST_NIGHT_DEFINITION).definition,
      FIRST_NIGHT_DEFINITION,
      "tampering one shared-owner identity cannot poison its sibling",
    );
    thresholdMetadata.metadataDigest = ARCHIVE_THRESHOLD_DEFINITION.digest;

    archiveMesh.userData.chunkKey = "9:9";
    const ownerTampered = inspectArchive(world, FIRST_NIGHT_DEFINITION);
    assert.equal(ownerTampered.definition, null);
    assert.equal(ownerTampered.integrity.sourceOwnershipMismatchCount, 1);
    archiveMesh.userData.chunkKey = "0:0";

    firstNightMetadata.definition.ownerChunk = { x: 1, z: 0 };
    const definitionOwnerTampered = inspectArchive(world, FIRST_NIGHT_DEFINITION);
    assert.equal(definitionOwnerTampered.definition, null);
    assert.equal(definitionOwnerTampered.integrity.definitionMismatchCount, 1);
    firstNightMetadata.definition.ownerChunk = { x: 0, z: 0 };

    archiveMesh.geometry.userData.digest = "tampered-geometry";
    const geometryTampered = inspectArchive(world, ARCHIVE_THRESHOLD_DEFINITION);
    assert.equal(geometryTampered.definition, null);
    assert.equal(geometryTampered.integrity.geometryDigestMismatchCount, 1);
    archiveMesh.geometry.userData.digest = archivePayload.digest;

    cinderMesh.position.x += 1;
    const transformTampered = inspectArchive(world, WARD_EMBER_DEFINITION);
    assert.equal(transformTampered.definition, null);
    assert.equal(transformTampered.integrity.transformMismatchCount, 1);
    cinderMesh.position.x -= 1;

    assert.deepEqual(inspectArchive(world, WARD_EMBER_DEFINITION).definition, WARD_EMBER_DEFINITION);
    assert.deepEqual(inspectArchive(world, ARCHIVE_THRESHOLD_DEFINITION).definition, ARCHIVE_THRESHOLD_DEFINITION);
    assert.deepEqual(inspectArchive(world, FIRST_NIGHT_DEFINITION).definition, FIRST_NIGHT_DEFINITION);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});
