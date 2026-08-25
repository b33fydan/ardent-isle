// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { ArchiveOwnerReloadTracker } from '../src/app/ArchiveOwnerReloadTracker.ts';

function observation(overrides = {}) {
  return {
    fixedUpdate: 1,
    timestampMs: 16.67,
    resourceState: 'carried',
    ownerResident: true,
    stateDigest: 'archive-state:carried',
    ...overrides,
  };
}

test('same-page owner proof requires carried resident, unload, then reload and emits once', () => {
  const tracker = new ArchiveOwnerReloadTracker();

  assert.equal(tracker.observe(observation({ resourceState: 'available' })), null);
  assert.equal(tracker.observe(observation({ fixedUpdate: 2, timestampMs: 33.34 })), null);
  assert.equal(tracker.observe(observation({
    fixedUpdate: 3,
    timestampMs: 50.01,
    ownerResident: false,
  })), null);
  const comparison = tracker.observe(observation({
    fixedUpdate: 4,
    timestampMs: 66.68,
  }));

  assert.deepEqual(comparison, {
    fixedUpdate: 4,
    timestampMs: 66.68,
    beforeUnload: 'archive-state:carried',
    afterReload: 'archive-state:carried',
    equal: true,
  });
  assert.equal(tracker.observe(observation({ fixedUpdate: 5, timestampMs: 83.35 })), null);
});

test('owner reload preserves a real digest mismatch instead of repairing it', () => {
  const tracker = new ArchiveOwnerReloadTracker();
  tracker.observe(observation());
  tracker.observe(observation({
    fixedUpdate: 2,
    timestampMs: 33.34,
    ownerResident: false,
    stateDigest: 'archive-state:changed-after-unload',
  }));

  assert.deepEqual(tracker.observe(observation({
    fixedUpdate: 3,
    timestampMs: 50.01,
    resourceState: 'available',
    stateDigest: 'archive-state:recreated',
  })), {
    fixedUpdate: 3,
    timestampMs: 50.01,
    beforeUnload: 'archive-state:carried',
    afterReload: 'archive-state:recreated',
    equal: false,
  });
});

test('an already absent owner cannot fabricate before-unload evidence', () => {
  const tracker = new ArchiveOwnerReloadTracker();
  tracker.observe(observation({ ownerResident: false }));
  tracker.observe(observation({
    fixedUpdate: 2,
    timestampMs: 33.34,
    resourceState: 'available',
    ownerResident: true,
  }));
  tracker.observe(observation({ fixedUpdate: 3, timestampMs: 50.01, ownerResident: false }));

  assert.equal(tracker.observe(observation({ fixedUpdate: 4, timestampMs: 66.68 })), null);
});
