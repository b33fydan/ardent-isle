// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { MeshBasicMaterial, Object3D } from "three";

import { WorldView } from "../src/app/WorldView.ts";
import {
  CHUNK_SIZE,
  CINDER_ROAD_ENCOUNTER,
  chunkKey,
} from "../src/world/index.ts";

class WorkerStub {
  onmessage = null;
  onerror = null;
  postMessage(): void {}
  terminate(): void {}
}

function ownerPayload() {
  return {
    id: 1,
    key: "-3:-3",
    coord: { x: -3, z: -3 },
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]),
    indices: new Uint32Array([0, 1, 2]),
    stats: { solidVoxelCount: 1, exposedFaceCount: 1, triangleCount: 1, vertexCount: 3 },
    digest: "owner-geometry-digest",
    buildMs: 1,
    ownedLandmarks: [],
    ownedGrappleAnchors: [],
    ownedEncounterDefinitions: [{
      definition: structuredClone(CINDER_ROAD_ENCOUNTER),
      metadataDigest: CINDER_ROAD_ENCOUNTER.digest,
    }],
  };
}

function inspectEvidence(records) {
  const counts = new Map();
  const duplicateIds = [];
  const ownerMismatches = [];
  const digestMismatches = [];
  const transformMismatches = [];

  for (const record of records) {
    const count = (counts.get(record.definition.id) ?? 0) + 1;
    counts.set(record.definition.id, count);
    const ownerKey = chunkKey(record.definition.ownerChunk);
    if (
      ownerKey !== record.sourceChunkKey
      || record.meshChunkKey !== record.sourceChunkKey
      || record.geometryChunkKey !== record.sourceChunkKey
    ) ownerMismatches.push(record.definition.id);
    if (
      record.metadataDigest !== record.definition.digest
      || record.geometryDigest !== record.registeredGeometryDigest
    ) digestMismatches.push(record.definition.id);
    const [sourceX, sourceZ] = record.sourceChunkKey.split(":").map(Number);
    if (
      record.meshOrigin.x !== sourceX * CHUNK_SIZE
      || record.meshOrigin.y !== 0
      || record.meshOrigin.z !== sourceZ * CHUNK_SIZE
    ) transformMismatches.push(record.definition.id);
  }
  for (const [id, count] of counts) if (count !== 1) duplicateIds.push(id);
  return { duplicateIds, ownerMismatches, digestMismatches, transformMismatches };
}

function containsThreeObject(value, seen = new Set()) {
  if (value instanceof Object3D) return true;
  if (value === null || typeof value !== "object" || seen.has(value)) return false;
  seen.add(value);
  return Object.values(value).some((child) => containsThreeObject(child, seen));
}

test("worker and committed resident metadata retain redundant plain encounter truth", () => {
  const workerSource = readFileSync(new URL("../src/app/chunk.worker.ts", import.meta.url), "utf8");
  const worldViewSource = readFileSync(new URL("../src/app/WorldView.ts", import.meta.url), "utf8");
  assert.match(workerSource, /ownedEncounterDefinitions: chunk\.encounters\.map/);
  assert.match(workerSource, /metadataDigest: definition\.digest/);
  assert.match(worldViewSource, /mesh\.userData\.ownedEncounterDefinitions/);
  assert.match(worldViewSource, /getResidentEncounterEvidence\(\)/);
  assert.doesNotMatch(worldViewSource, /new Mesh\([^\n]*encounter/i);
});

test("resident encounter evidence is defensive, monotonic, and exposes independent integrity layers", () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView("resident-encounter-evidence", material);

  try {
    assert.equal(world.getEncounterEvidenceRevision(), 0);
    world.update(-31.5, -27);
    world.completed.push(ownerPayload());
    world.update(-31.5, -27);
    assert.equal(world.getEncounterEvidenceRevision(), 1);

    const records = world.getResidentEncounterEvidence();
    assert.equal(records.length, 1);
    assert.deepEqual(records[0], {
      sourceChunkKey: "-3:-3",
      meshChunkKey: "-3:-3",
      geometryChunkKey: "-3:-3",
      geometryDigest: "owner-geometry-digest",
      registeredGeometryDigest: "owner-geometry-digest",
      meshOrigin: { x: -36, y: 0, z: -36 },
      metadataDigest: CINDER_ROAD_ENCOUNTER.digest,
      definition: CINDER_ROAD_ENCOUNTER,
    });
    assert.deepEqual(world.getResidentEncounters(), [CINDER_ROAD_ENCOUNTER]);
    assert.equal(Object.isFrozen(records[0]), true);
    assert.equal(Object.isFrozen(records[0].definition), true);
    assert.equal(Object.isFrozen(records[0].definition.enemy.spawn), true);
    assert.equal(containsThreeObject(records[0]), false);
    assert.deepEqual(inspectEvidence(records), {
      duplicateIds: [],
      ownerMismatches: [],
      digestMismatches: [],
      transformMismatches: [],
    });

    assert.throws(() => {
      records[0].definition.enemy.spawn.x = 999;
    }, TypeError);
    assert.equal(
      world.getResidentEncounterEvidence()[0].definition.enemy.spawn.x,
      CINDER_ROAD_ENCOUNTER.enemy.spawn.x,
    );

    const mesh = world.residents.get("-3:-3");
    const metadata = mesh.userData.ownedEncounterDefinitions;

    metadata.push(structuredClone(metadata[0]));
    assert.deepEqual(inspectEvidence(world.getResidentEncounterEvidence()).duplicateIds, ["cinder-court"]);
    metadata.pop();

    metadata[0].definition.ownerChunk = { x: -2, z: -3 };
    assert.deepEqual(inspectEvidence(world.getResidentEncounterEvidence()).ownerMismatches, ["cinder-court"]);
    metadata[0].definition.ownerChunk = { x: -3, z: -3 };

    metadata[0].metadataDigest = "tampered-definition-digest";
    assert.deepEqual(inspectEvidence(world.getResidentEncounterEvidence()).digestMismatches, ["cinder-court"]);
    metadata[0].metadataDigest = CINDER_ROAD_ENCOUNTER.digest;

    mesh.geometry.userData.digest = "tampered-geometry-digest";
    assert.deepEqual(inspectEvidence(world.getResidentEncounterEvidence()).digestMismatches, ["cinder-court"]);
    mesh.geometry.userData.digest = "owner-geometry-digest";

    mesh.position.x += 1;
    assert.deepEqual(inspectEvidence(world.getResidentEncounterEvidence()).transformMismatches, ["cinder-court"]);
    mesh.position.x -= 1;

    world.update(60, 60);
    assert.equal(world.getEncounterEvidenceRevision(), 2);
    assert.deepEqual(world.getResidentEncounterEvidence(), []);

    world.update(-31.5, -27);
    world.completed.push(ownerPayload());
    world.update(-31.5, -27);
    assert.equal(world.getEncounterEvidenceRevision(), 3);
    assert.equal(world.getResidentEncounterEvidence().length, 1);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});
