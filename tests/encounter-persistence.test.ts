// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  encounterStateKey,
  readEncounterPersistentState,
  writeEncounterPersistentState,
} from '../src/app/EncounterPersistence.ts';
import { CINDER_ROAD_ENCOUNTER } from '../src/world/cinderRoadEncounter.ts';
import { WorldStateStore } from '../src/world/state.ts';

test('encounter persistence uses one stable scalar-only world-state record', () => {
  const store = new WorldStateStore();
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);
  writeEncounterPersistentState(store, {
    version: 1,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
  });
  assert.deepEqual(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), {
    version: 1,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
  });
  assert.equal(
    JSON.stringify(WorldStateStore.fromSnapshot(JSON.parse(JSON.stringify(store.snapshot()))).snapshot()),
    JSON.stringify(store.snapshot()),
  );
});

test('a prior definition digest remains visible for controller quarantine', () => {
  const store = new WorldStateStore();
  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    version: 1,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: 'cinder-court-v0:stale',
    defeated: true,
  });
  assert.equal(
    readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER)?.definitionDigest,
    'cinder-court-v0:stale',
  );
});

test('malformed or wrong-encounter scalar records are ignored safely', () => {
  const store = new WorldStateStore();
  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    version: 1,
    encounterId: 'other',
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
  });
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);
  assert.throws(() => encounterStateKey('  '), /cannot be empty/);
});
