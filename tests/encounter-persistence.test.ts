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
  const persisted = {
    version: 2,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
    defeatPositionX: -31.25,
    defeatPositionY: 8,
    defeatPositionZ: -28.25,
    defeatFacingX: 0.6,
    defeatFacingZ: 0.8,
  } as const;
  writeEncounterPersistentState(store, persisted);
  assert.deepEqual(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), persisted);
  assert.equal(
    JSON.stringify(WorldStateStore.fromSnapshot(JSON.parse(JSON.stringify(store.snapshot()))).snapshot()),
    JSON.stringify(store.snapshot()),
  );
});

test('a prior definition digest remains visible for controller quarantine', () => {
  const store = new WorldStateStore();
  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    version: 2,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: 'cinder-court-v0:stale',
    defeated: true,
    defeatPositionX: -31.25,
    defeatPositionY: 8,
    defeatPositionZ: -28.25,
    defeatFacingX: 0.6,
    defeatFacingZ: 0.8,
  });
  assert.equal(
    readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER)?.definitionDigest,
    'cinder-court-v0:stale',
  );
});

test('malformed or wrong-encounter scalar records are ignored safely', () => {
  const store = new WorldStateStore();
  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    version: 2,
    encounterId: 'other',
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
    defeatPositionX: -31.25,
    defeatPositionY: 8,
    defeatPositionZ: -28.25,
    defeatFacingX: 0.6,
    defeatFacingZ: 0.8,
  });
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);

  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    version: 2,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
    defeatPositionX: null,
    defeatPositionY: null,
    defeatPositionZ: null,
    defeatFacingX: null,
    defeatFacingZ: null,
  });
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);

  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    version: 1,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
  });
  assert.equal(
    readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER),
    null,
    'the old boolean-only schema cannot invent a transform on page reload',
  );
  assert.throws(() => encounterStateKey('  '), /cannot be empty/);
});

test('finite terminal transforms outside authored bounds or with non-unit facing are ignored', () => {
  const store = new WorldStateStore();
  const base = {
    version: 2,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: CINDER_ROAD_ENCOUNTER.digest,
    defeated: true,
    defeatPositionX: -31.25,
    defeatPositionY: CINDER_ROAD_ENCOUNTER.floorY,
    defeatPositionZ: -28.25,
    defeatFacingX: 0.6,
    defeatFacingZ: 0.8,
  };

  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    ...base,
    defeatPositionX: CINDER_ROAD_ENCOUNTER.bodyCenterBounds.max.x,
  });
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);

  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    ...base,
    defeatPositionY: CINDER_ROAD_ENCOUNTER.floorY + 1,
  });
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);

  store.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
    ...base,
    defeatFacingX: 1,
    defeatFacingZ: 1,
  });
  assert.equal(readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER), null);
});
