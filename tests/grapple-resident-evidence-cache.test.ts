// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { GrappleResidentEvidenceCache } from '../src/app/GrappleResidentEvidenceCache.ts';

function evidence(label) {
  return Object.freeze({
    index: Object.freeze({ digest: label, anchors: [], issues: [], duplicateIds: [], transformMismatchIds: [], descriptorMismatchIds: [], invalidOwnerIds: [] }),
    integrity: Object.freeze({
      inspectedRecordCount: 0,
      duplicateCount: 0,
      sourceOwnershipMismatchCount: 0,
      definitionMismatchCount: 0,
      digestMismatchCount: 0,
      residencyMismatchCount: 0,
      transformMismatchCount: 0,
    }),
    viewDefinitions: Object.freeze([]),
  });
}

test('resident evidence cache shares one snapshot only within one world revision', () => {
  const cache = new GrappleResidentEvidenceCache();
  let builds = 0;
  const first = cache.get(3, () => {
    builds += 1;
    return evidence('revision-3');
  });
  const same = cache.get(3, () => {
    builds += 1;
    return evidence('unexpected-rebuild');
  });
  const changed = cache.get(4, () => {
    builds += 1;
    return evidence('revision-4');
  });

  assert.strictEqual(same, first);
  assert.notStrictEqual(changed, first);
  assert.equal(changed.index.digest, 'revision-4');
  assert.equal(builds, 2);
});
