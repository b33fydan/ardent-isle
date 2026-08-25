// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import { inspectResidentArchiveFirstNightDefinition } from '../src/app/ArchiveFirstNightResidentEvidence.ts';
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  FIRST_NIGHT_DEFINITION,
  WARD_EMBER_DEFINITION,
  chunkKey,
} from '../src/world/index.ts';

function record(definition, overrides = {}) {
  const ownerKey = chunkKey(definition.ownerChunk);
  return {
    sourceChunkKey: ownerKey,
    meshChunkKey: ownerKey,
    geometryChunkKey: ownerKey,
    geometryDigest: 'geometry',
    registeredGeometryDigest: 'geometry',
    meshOrigin: {
      x: definition.ownerChunk.x * 12,
      y: 0,
      z: definition.ownerChunk.z * 12,
    },
    metadataDigest: definition.digest,
    definition: structuredClone(definition),
    ...overrides,
  };
}

test('shared owner facts are inspected by identity rather than load order', () => {
  const records = [
    record(FIRST_NIGHT_DEFINITION),
    record(ARCHIVE_THRESHOLD_DEFINITION),
    record(WARD_EMBER_DEFINITION),
  ];
  const threshold = inspectResidentArchiveFirstNightDefinition(
    records,
    ['0:0', '-3:-3'],
    ARCHIVE_THRESHOLD_DEFINITION,
  );
  assert.deepEqual(threshold.definition, ARCHIVE_THRESHOLD_DEFINITION);
  assert.equal(threshold.integrity.inspectedRecordCount, 1);
  assert.equal(threshold.integrity.duplicateCount, 0);
});

test('duplicate, digest, owner, geometry, and transform tampering quarantine truth', () => {
  const ownerKey = chunkKey(WARD_EMBER_DEFINITION.ownerChunk);
  const duplicate = inspectResidentArchiveFirstNightDefinition(
    [record(WARD_EMBER_DEFINITION), record(WARD_EMBER_DEFINITION)],
    [ownerKey],
    WARD_EMBER_DEFINITION,
  );
  assert.equal(duplicate.definition, null);
  assert.equal(duplicate.integrity.duplicateCount, 1);

  const tampered = inspectResidentArchiveFirstNightDefinition([
    record(WARD_EMBER_DEFINITION, {
      sourceChunkKey: '-2:-3',
      meshOrigin: { x: 0, y: 1, z: 0 },
      metadataDigest: 'wrong',
      geometryDigest: 'observed',
      registeredGeometryDigest: 'registered',
      definition: { ...structuredClone(WARD_EMBER_DEFINITION), title: 'Tampered' },
    }),
  ], [ownerKey], WARD_EMBER_DEFINITION);
  assert.equal(tampered.definition, null);
  assert.equal(tampered.integrity.sourceOwnershipMismatchCount, 1);
  assert.equal(tampered.integrity.definitionMismatchCount, 1);
  assert.equal(tampered.integrity.metadataDigestMismatchCount, 1);
  assert.equal(tampered.integrity.geometryDigestMismatchCount, 1);
  assert.equal(tampered.integrity.transformMismatchCount, 1);
});

test('missing is explicit only while the authored owner is resident', () => {
  assert.equal(inspectResidentArchiveFirstNightDefinition(
    [],
    ['0:0'],
    FIRST_NIGHT_DEFINITION,
  ).integrity.missingCount, 1);
  assert.equal(inspectResidentArchiveFirstNightDefinition(
    [],
    [],
    FIRST_NIGHT_DEFINITION,
  ).integrity.missingCount, 0);
});
