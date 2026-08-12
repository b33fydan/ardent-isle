// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import { readFileSync } from 'node:fs';

import { MeshBasicMaterial } from 'three';

import { inspectResidentGrappleAnchors } from '../src/app/GrappleResidentEvidence.ts';
import { WorldView } from '../src/app/WorldView.ts';
import { RETRIEVAL_SPAN } from '../src/world/index.ts';

test('worker payload and resident world retain plain grapple-anchor metadata', () => {
  const worker = readFileSync(new URL('../src/app/chunk.worker.ts', import.meta.url), 'utf8');
  const worldView = readFileSync(new URL('../src/app/WorldView.ts', import.meta.url), 'utf8');
  assert.match(worker, /ownedGrappleAnchors: chunk\.grappleAnchors/);
  assert.match(worldView, /getResidentGrappleAnchors\(\)/);
  assert.match(worldView, /getResidentGrappleAnchorEvidence\(\)/);
  assert.match(worldView, /mesh\.userData\.ownedGrappleAnchors/);
  assert.doesNotMatch(worldView, /new Mesh\([^\n]*grapple/i);
});

class WorkerStub {
  onmessage = null;
  onerror = null;
  postMessage(): void {}
  terminate(): void {}
}

function payloadForReturnAnchor() {
  return {
    id: 1,
    key: '-2:-2',
    coord: { x: -2, z: -2 },
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]),
    indices: new Uint32Array([0, 1, 2]),
    stats: { solidVoxelCount: 1, exposedFaceCount: 1, triangleCount: 1, vertexCount: 3 },
    digest: 'live-geometry-digest',
    buildMs: 1,
    ownedLandmarks: [],
    ownedGrappleAnchors: [
      structuredClone(RETRIEVAL_SPAN.anchors.find((anchor) => anchor.id.endsWith(':return'))),
    ],
  };
}

test('committed resident evidence reports the actual mesh source and endpoint residency', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('resident-anchor-evidence', material);
  try {
    assert.equal(world.getGrappleEvidenceRevision(), 0);
    world.update(-20, -15);
    world.completed.push(payloadForReturnAnchor());
    world.update(-20, -15);
    assert.equal(world.getGrappleEvidenceRevision(), 1, 'resident commit invalidates evidence');

    const records = world.getResidentGrappleAnchorEvidence();
    assert.equal(records.length, 1);
    assert.deepEqual(records[0].meshOrigin, { x: -24, y: 0, z: -24 });
    assert.equal(records[0].sourceChunkKey, '-2:-2');
    assert.equal(records[0].meshChunkKey, '-2:-2');
    assert.equal(records[0].geometryChunkKey, '-2:-2');
    assert.equal(records[0].geometryDigest, 'live-geometry-digest');
    assert.equal(records[0].registeredGeometryDigest, 'live-geometry-digest');
    assert.equal(records[0].socketResident, true);
    assert.equal(records[0].landingResident, true);

    const inspected = inspectResidentGrappleAnchors(records, world.getStats().residentKeys);
    assert.equal(inspected.integrity.transformMismatchCount, 0);
    assert.equal(inspected.index.anchors.length, 1);

    world.update(60, 60);
    assert.equal(world.getGrappleEvidenceRevision(), 2, 'resident removal invalidates evidence');
    assert.equal(world.getResidentGrappleAnchorEvidence().length, 0);
    world.update(-20, -15);
    world.completed.push(payloadForReturnAnchor());
    world.update(-20, -15);
    assert.equal(world.getGrappleEvidenceRevision(), 3, 'resident reload invalidates evidence');
    const reloaded = inspectResidentGrappleAnchors(
      world.getResidentGrappleAnchorEvidence(),
      world.getStats().residentKeys,
    );
    assert.equal(reloaded.integrity.duplicateCount, 0);
    assert.deepEqual(
      reloaded.index.anchors.map((record) => record.definition.id),
      ['retrieval-span:return'],
    );

    world.residents.get('-2:-2').userData.chunkKey = '-9:-9';
    const tampered = inspectResidentGrappleAnchors(
      world.getResidentGrappleAnchorEvidence(),
      world.getStats().residentKeys,
    );
    assert.equal(tampered.integrity.sourceOwnershipMismatchCount, 1);
    assert.equal(tampered.index.anchors[0].socketResident, false);

    world.residents.get('-2:-2').userData.chunkKey = '-2:-2';
    world.residents.get('-2:-2').geometry.userData.digest = 'tampered-digest';
    const digestTampered = inspectResidentGrappleAnchors(
      world.getResidentGrappleAnchorEvidence(),
      world.getStats().residentKeys,
    );
    assert.equal(digestTampered.integrity.digestMismatchCount, 1);
    assert.deepEqual(digestTampered.index.descriptorMismatchIds, ['retrieval-span:return']);
    assert.equal(digestTampered.index.anchors.length, 0);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});
