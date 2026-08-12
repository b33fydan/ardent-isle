// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { inspectResidentGrappleAnchors } from '../src/app/GrappleResidentEvidence.ts';
import { CHUNK_SIZE, RETRIEVAL_SPAN, chunkKey, worldToChunk } from '../src/world/index.ts';

const RESIDENT_KEYS = Object.freeze(['-3:-2', '-2:-2']);

function evidenceFor(definition, overrides = {}) {
  const sourceChunkKey = chunkKey(definition.ownerChunk);
  const socketChunkKey = chunkKey(worldToChunk(
    Math.floor(definition.socket.x),
    Math.floor(definition.socket.z),
  ));
  const landingChunkKey = chunkKey(worldToChunk(
    Math.floor(definition.landing.x),
    Math.floor(definition.landing.z),
  ));
  return {
    sourceChunkKey,
    meshChunkKey: sourceChunkKey,
    geometryChunkKey: sourceChunkKey,
    geometryDigest: `geometry-${sourceChunkKey}`,
    registeredGeometryDigest: `geometry-${sourceChunkKey}`,
    meshOrigin: {
      x: definition.ownerChunk.x * CHUNK_SIZE,
      y: 0,
      z: definition.ownerChunk.z * CHUNK_SIZE,
    },
    definition: structuredClone(definition),
    socketChunkKey,
    landingChunkKey,
    socketResident: true,
    landingResident: true,
    ...overrides,
  };
}

test('live resident anchor evidence passes only with exact owner, transform, digest, and endpoints', () => {
  const records = RETRIEVAL_SPAN.anchors.map((definition) => evidenceFor(definition));
  const result = inspectResidentGrappleAnchors(records, RESIDENT_KEYS);
  assert.deepEqual(result.integrity, {
    inspectedRecordCount: 2,
    duplicateCount: 0,
    sourceOwnershipMismatchCount: 0,
    definitionMismatchCount: 0,
    digestMismatchCount: 0,
    residencyMismatchCount: 0,
    transformMismatchCount: 0,
  });
  assert.deepEqual(
    result.index.anchors.map((record) => record.definition.id),
    ['retrieval-span:far', 'retrieval-span:return'],
  );
  assert.ok(result.index.anchors.every((record) => record.socketResident && record.landingResident));
});

test('every live-integrity failure category is explicit and invalid records are unavailable', () => {
  const [far, returnAnchor] = RETRIEVAL_SPAN.anchors;
  const movedFar = structuredClone(far);
  movedFar.socket.x += 1;
  const badRouteReturn = structuredClone(returnAnchor);
  badRouteReturn.routeDigest = 'wrong-route-digest';
  const records = [
    evidenceFor(far, { meshChunkKey: '-9:-9' }),
    evidenceFor(movedFar),
    evidenceFor(badRouteReturn),
    evidenceFor(returnAnchor, { landingResident: false }),
  ];
  const result = inspectResidentGrappleAnchors(records, RESIDENT_KEYS);
  assert.equal(result.integrity.inspectedRecordCount, 4);
  assert.equal(result.integrity.duplicateCount, 2);
  assert.equal(result.integrity.sourceOwnershipMismatchCount, 1);
  assert.equal(result.integrity.definitionMismatchCount, 1);
  assert.equal(result.integrity.digestMismatchCount, 1);
  assert.equal(result.integrity.residencyMismatchCount, 1);
  assert.equal(result.integrity.transformMismatchCount, 4);
  assert.equal(result.index.anchors.length, 0, 'ambiguous/invalid IDs cannot become selectable');
});

test('missing metadata on a resident owner chunk is a definition mismatch', () => {
  const result = inspectResidentGrappleAnchors([], RESIDENT_KEYS);
  assert.equal(result.integrity.inspectedRecordCount, 0);
  assert.equal(result.integrity.definitionMismatchCount, 2);
  assert.equal(result.integrity.transformMismatchCount, 2);
  assert.equal(result.index.anchors.length, 0);
});
