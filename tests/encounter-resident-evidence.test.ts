// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import { EncounterResidentEvidenceCache } from '../src/app/EncounterResidentEvidenceCache.ts';
import { inspectResidentEncounters } from '../src/app/EncounterResidentEvidence.ts';
import {
  CHUNK_SIZE,
  CINDER_ROAD_ENCOUNTER,
  FIRST_NIGHT_DEFINITION,
  chunkKey,
} from '../src/world/index.ts';

const ownerKey = chunkKey(CINDER_ROAD_ENCOUNTER.ownerChunk);

function record(overrides = {}) {
  return {
    sourceChunkKey: ownerKey,
    meshChunkKey: ownerKey,
    geometryChunkKey: ownerKey,
    geometryDigest: 'geometry-1',
    registeredGeometryDigest: 'geometry-1',
    meshOrigin: {
      x: CINDER_ROAD_ENCOUNTER.ownerChunk.x * CHUNK_SIZE,
      y: 0,
      z: CINDER_ROAD_ENCOUNTER.ownerChunk.z * CHUNK_SIZE,
    },
    metadataDigest: CINDER_ROAD_ENCOUNTER.digest,
    definition: structuredClone(CINDER_ROAD_ENCOUNTER),
    ...overrides,
  };
}

test('clean live encounter evidence exposes exactly one authored definition', () => {
  const evidence = inspectResidentEncounters([record()], [ownerKey]);
  assert.deepEqual(evidence.definition, CINDER_ROAD_ENCOUNTER);
  assert.deepEqual(evidence.integrity, {
    inspectedRecordCount: 1,
    duplicateCount: 0,
    missingCount: 0,
    sourceOwnershipMismatchCount: 0,
    definitionMismatchCount: 0,
    metadataDigestMismatchCount: 0,
    geometryDigestMismatchCount: 0,
    transformMismatchCount: 0,
  });
  assert.equal(Object.isFrozen(evidence), true);
  assert.equal(Object.isFrozen(evidence.integrity), true);
});

test('duplicates and every independent mismatch quarantine live truth', () => {
  const duplicate = inspectResidentEncounters([record(), record()], [ownerKey]);
  assert.equal(duplicate.definition, null);
  assert.equal(duplicate.integrity.duplicateCount, 1);

  const mismatched = inspectResidentEncounters([
    record({
      sourceChunkKey: '-2:-3',
      meshOrigin: { x: 0, y: 1, z: 0 },
      metadataDigest: 'wrong',
      geometryDigest: 'observed',
      registeredGeometryDigest: 'registered',
      definition: { ...structuredClone(CINDER_ROAD_ENCOUNTER), title: 'Tampered' },
    }),
  ], [ownerKey]);
  assert.equal(mismatched.definition, null);
  assert.equal(mismatched.integrity.sourceOwnershipMismatchCount, 1);
  assert.equal(mismatched.integrity.transformMismatchCount, 1);
  assert.equal(mismatched.integrity.definitionMismatchCount, 1);
  assert.equal(mismatched.integrity.metadataDigestMismatchCount, 1);
  assert.equal(mismatched.integrity.geometryDigestMismatchCount, 1);
});

test('resident missing metadata is explicit while an unloaded owner is simply unavailable', () => {
  assert.equal(inspectResidentEncounters([], [ownerKey]).integrity.missingCount, 1);
  assert.equal(inspectResidentEncounters([], []).integrity.missingCount, 0);
});

test('revision cache shares one inspected object and rebuilds only after world change', () => {
  const cache = new EncounterResidentEvidenceCache();
  let builds = 0;
  const build = () => {
    builds += 1;
    return inspectResidentEncounters([record()], [ownerKey]);
  };
  const first = cache.get(1, build);
  assert.strictEqual(cache.get(1, build), first);
  assert.equal(builds, 1);
  assert.notStrictEqual(cache.get(2, build), first);
  assert.equal(builds, 2);
  assert.throws(() => cache.get(-1, build), /nonnegative integer/);
});

test('an unrelated valid encounter does not poison requested identity or cache key', () => {
  const firstNightOwner = chunkKey(FIRST_NIGHT_DEFINITION.ownerChunk);
  const firstNightRecord = record({
    sourceChunkKey: firstNightOwner,
    meshChunkKey: firstNightOwner,
    geometryChunkKey: firstNightOwner,
    meshOrigin: { x: 0, y: 0, z: 0 },
    metadataDigest: FIRST_NIGHT_DEFINITION.digest,
    definition: structuredClone(FIRST_NIGHT_DEFINITION),
  });
  const records = [firstNightRecord, record()];
  assert.deepEqual(
    inspectResidentEncounters(records, [ownerKey, firstNightOwner], CINDER_ROAD_ENCOUNTER).definition,
    CINDER_ROAD_ENCOUNTER,
  );
  assert.deepEqual(
    inspectResidentEncounters(records, [ownerKey, firstNightOwner], FIRST_NIGHT_DEFINITION).definition,
    FIRST_NIGHT_DEFINITION,
  );

  const cache = new EncounterResidentEvidenceCache();
  const cinder = cache.get(
    4,
    () => inspectResidentEncounters(records, [ownerKey, firstNightOwner], CINDER_ROAD_ENCOUNTER),
    CINDER_ROAD_ENCOUNTER,
  );
  const firstNight = cache.get(
    4,
    () => inspectResidentEncounters(records, [ownerKey, firstNightOwner], FIRST_NIGHT_DEFINITION),
    FIRST_NIGHT_DEFINITION,
  );
  assert.notStrictEqual(firstNight, cinder);
  assert.equal(firstNight.definition?.id, FIRST_NIGHT_DEFINITION.id);
});
