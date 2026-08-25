// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID,
  createInitialArchiveFirstNightPersistentState,
  getArchiveFirstNightEncounterPersistenceTruth,
  loadArchiveFirstNightPersistentState,
  readArchiveFirstNightPersistentState,
  serializeArchiveFirstNightPersistentState,
  validateArchiveFirstNightPersistentState,
  writeArchiveFirstNightPersistentState,
} from "../src/app/ArchiveFirstNightPersistence.ts";
import {
  encounterStateKey,
  writeEncounterPersistentState,
} from "../src/app/EncounterPersistence.ts";
import {
  ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
  FIRST_NIGHT_DEFINITION,
} from "../src/world/archiveFirstNight.ts";
import { CINDER_ROAD_ENCOUNTER } from "../src/world/cinderRoadEncounter.ts";
import { WorldStateStore } from "../src/world/state.ts";

function setCinderDefeated(store, digest = CINDER_ROAD_ENCOUNTER.digest) {
  writeEncounterPersistentState(store, {
    version: 2,
    encounterId: CINDER_ROAD_ENCOUNTER.id,
    definitionDigest: digest,
    defeated: true,
    defeatPositionX: -31.5,
    defeatPositionY: 8,
    defeatPositionZ: -28.5,
    defeatFacingX: 0,
    defeatFacingZ: 1,
  });
}

function setFirstNightDefeated(store, digest = FIRST_NIGHT_DEFINITION.digest) {
  store.setStableEntityState(encounterStateKey(FIRST_NIGHT_DEFINITION.id), {
    version: 2,
    encounterId: FIRST_NIGHT_DEFINITION.id,
    definitionDigest: digest,
    defeated: true,
    defeatPositionX: 1.5,
    defeatPositionY: 5,
    defeatPositionZ: 4.5,
    defeatFacingX: 0,
    defeatFacingZ: -1,
  });
}

function archiveState(overrides = {}) {
  return Object.freeze({
    version: 1,
    definitionDigest: ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
    resourceState: "locked",
    beaconPlaced: false,
    beaconCellX: null,
    beaconCellZ: null,
    cyclePhase: "day",
    phaseUpdate: 0,
    nightOutcome: "pending",
    ...overrides,
  });
}

test("absent legacy state migrates once to exact locked day when Cinder is not durably defeated", () => {
  const store = new WorldStateStore();
  assert.equal(readArchiveFirstNightPersistentState(store).status, "missing");
  const migrated = loadArchiveFirstNightPersistentState(store);
  assert.equal(migrated.status, "migrated");
  assert.deepEqual(migrated.state, createInitialArchiveFirstNightPersistentState(false));
  assert.equal(migrated.state.resourceState, "locked");
  assert.equal(loadArchiveFirstNightPersistentState(store).status, "matched");
  assert.equal(store.snapshot().stableEntities.filter(({ id }) => id === ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID).length, 1);
});

test("exact matching Slice 2B defeat migrates once to one available Ember without changing Watcher truth", () => {
  const store = new WorldStateStore();
  setCinderDefeated(store);
  const cinderBefore = store.getStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id));
  const migrated = loadArchiveFirstNightPersistentState(store);
  assert.equal(migrated.status, "migrated");
  assert.equal(migrated.state.resourceState, "available");
  assert.equal(migrated.state.cyclePhase, "day");
  assert.deepEqual(store.getStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id)), cinderBefore);
  const second = loadArchiveFirstNightPersistentState(store);
  assert.equal(second.status, "matched");
  assert.deepEqual(second.state, migrated.state);
  assert.equal(store.snapshot().stableEntities.filter(({ id }) => id === ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID).length, 1);
});

test("stale, malformed, or nonterminal Cinder records cannot grant migration reward", () => {
  const stale = new WorldStateStore();
  setCinderDefeated(stale, "cinder-court-v0:stale");
  assert.equal(loadArchiveFirstNightPersistentState(stale).state.resourceState, "locked");

  const malformed = new WorldStateStore();
  malformed.setStableEntityState(encounterStateKey(CINDER_ROAD_ENCOUNTER.id), {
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
  assert.equal(loadArchiveFirstNightPersistentState(malformed).state.resourceState, "locked");
});

test("all legal scalar states satisfy exact cross-record and phase-update invariants", () => {
  const lockedTruth = { cinderDefeated: false, firstNightDefeated: false };
  const cinderTruth = { cinderDefeated: true, firstNightDefeated: false };
  const terminalTruth = { cinderDefeated: true, firstNightDefeated: true };
  const legal = [
    [archiveState(), lockedTruth],
    [archiveState({ resourceState: "available" }), cinderTruth],
    [archiveState({ resourceState: "carried", cyclePhase: "dusk-return", phaseUpdate: 0 }), cinderTruth],
    [archiveState({ resourceState: "carried", cyclePhase: "dusk-return", phaseUpdate: 240 }), cinderTruth],
    [archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 0, beaconCellZ: 3, cyclePhase: "dusk-arming", phaseUpdate: 0 }), cinderTruth],
    [archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 2, beaconCellZ: 5, cyclePhase: "dusk-arming", phaseUpdate: 479 }), cinderTruth],
    [archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 1, beaconCellZ: 4, cyclePhase: "night", phaseUpdate: 0 }), cinderTruth],
    [archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 1, beaconCellZ: 5, cyclePhase: "first-dawn", phaseUpdate: 0, nightOutcome: "defeated" }), terminalTruth],
    [archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 1, beaconCellZ: 5, cyclePhase: "first-dawn", phaseUpdate: 240, nightOutcome: "defeated" }), terminalTruth],
  ];
  for (const [state, truth] of legal) {
    assert.deepEqual(validateArchiveFirstNightPersistentState(state, truth), []);
  }
});

test("illegal cells, resource conservation, cross-record truth, phases, and update bounds are rejected", () => {
  const cinderTruth = { cinderDefeated: true, firstNightDefeated: false };
  const fixtures = [
    archiveState({ resourceState: "available", beaconCellX: 0 }),
    archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 3, beaconCellZ: 5, cyclePhase: "night" }),
    archiveState({ resourceState: "spent", beaconPlaced: false, beaconCellX: 0, beaconCellZ: 3, cyclePhase: "night" }),
    archiveState({ resourceState: "carried", cyclePhase: "day" }),
    archiveState({ resourceState: "carried", cyclePhase: "dusk-return", phaseUpdate: 241 }),
    archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 0, beaconCellZ: 3, cyclePhase: "dusk-arming", phaseUpdate: 480 }),
    archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 0, beaconCellZ: 3, cyclePhase: "night", phaseUpdate: 1 }),
    archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 0, beaconCellZ: 3, cyclePhase: "first-dawn", nightOutcome: "defeated" }),
  ];
  for (const state of fixtures) {
    assert.ok(validateArchiveFirstNightPersistentState(state, cinderTruth).length > 0);
  }
  assert.ok(validateArchiveFirstNightPersistentState(
    archiveState({ resourceState: "available" }),
    { cinderDefeated: false, firstNightDefeated: false },
  ).includes("cinder-defeat-equivalence"));
});

test("wrong digest, malformed schema, and invalid invariants are quarantined without overwrite", () => {
  const wrongDigest = new WorldStateStore();
  wrongDigest.setStableEntityState(ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID, serializeArchiveFirstNightPersistentState(
    archiveState({ definitionDigest: "archive-first-night-v0:stale" }),
  ));
  const wrongBefore = wrongDigest.getStableEntityState(ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID);
  const wrong = loadArchiveFirstNightPersistentState(wrongDigest);
  assert.equal(wrong.status, "quarantined");
  assert.equal(wrong.error.code, "definition-digest-mismatch");
  assert.equal(wrong.error.storedDefinitionDigest, "archive-first-night-v0:stale");
  assert.deepEqual(wrongDigest.getStableEntityState(ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID), wrongBefore);

  const malformed = new WorldStateStore();
  malformed.setStableEntityState(ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID, {
    ...serializeArchiveFirstNightPersistentState(archiveState()),
    phaseUpdate: 0.5,
    unexpected: true,
  });
  const malformedResult = loadArchiveFirstNightPersistentState(malformed);
  assert.equal(malformedResult.status, "quarantined");
  assert.equal(malformedResult.error.code, "schema-invalid");
  assert.ok(malformedResult.error.issues.includes("phaseUpdate"));
  assert.ok(malformedResult.error.issues.includes("unexpected:unexpected"));

  const inconsistent = new WorldStateStore();
  setCinderDefeated(inconsistent);
  inconsistent.setStableEntityState(
    ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID,
    serializeArchiveFirstNightPersistentState(archiveState()),
  );
  const invalidResult = loadArchiveFirstNightPersistentState(inconsistent);
  assert.equal(invalidResult.status, "quarantined");
  assert.equal(invalidResult.error.code, "invariant-invalid");
  assert.ok(invalidResult.error.issues.includes("cinder-defeat-equivalence"));
});

test("writes validate before mutation and scalar snapshots round-trip exactly", () => {
  const store = new WorldStateStore();
  setCinderDefeated(store);
  const carried = archiveState({ resourceState: "carried", cyclePhase: "dusk-return", phaseUpdate: 37 });
  writeArchiveFirstNightPersistentState(store, carried);
  assert.deepEqual(readArchiveFirstNightPersistentState(store).state, carried);
  assert.deepEqual(getArchiveFirstNightEncounterPersistenceTruth(store), {
    cinderDefeated: true,
    firstNightDefeated: false,
  });
  const before = JSON.stringify(store.snapshot());
  assert.throws(() => writeArchiveFirstNightPersistentState(
    store,
    archiveState({ resourceState: "spent", beaconPlaced: true, beaconCellX: 9, beaconCellZ: 9, cyclePhase: "night" }),
  ), /Invalid Archive First Night persistence/);
  assert.equal(JSON.stringify(store.snapshot()), before);

  const reloaded = WorldStateStore.fromSnapshot(JSON.parse(JSON.stringify(store.snapshot())));
  assert.deepEqual(readArchiveFirstNightPersistentState(reloaded).state, carried);
  assert.equal(JSON.stringify(reloaded.snapshot()), JSON.stringify(store.snapshot()));
});

test("First Dawn requires and preserves a matching terminal First Night record", () => {
  const store = new WorldStateStore();
  setCinderDefeated(store);
  setFirstNightDefeated(store);
  const terminal = archiveState({
    resourceState: "spent",
    beaconPlaced: true,
    beaconCellX: 2,
    beaconCellZ: 4,
    cyclePhase: "first-dawn",
    phaseUpdate: 240,
    nightOutcome: "defeated",
  });
  writeArchiveFirstNightPersistentState(store, terminal);
  const result = readArchiveFirstNightPersistentState(store);
  assert.equal(result.status, "matched");
  assert.deepEqual(result.state, terminal);

  const staleNight = new WorldStateStore();
  setCinderDefeated(staleNight);
  setFirstNightDefeated(staleNight, "first-night-v0:stale");
  staleNight.setStableEntityState(
    ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID,
    serializeArchiveFirstNightPersistentState(terminal),
  );
  const staleResult = readArchiveFirstNightPersistentState(staleNight);
  assert.equal(staleResult.status, "quarantined");
  assert.ok(staleResult.error.issues.includes("first-dawn-equivalence"));
  assert.ok(staleResult.error.issues.includes("night-defeat-equivalence"));
});

test("finite but out-of-bounds First Night terminal truth quarantines the archive record", () => {
  const store = new WorldStateStore();
  setCinderDefeated(store);
  setFirstNightDefeated(store);
  const terminal = archiveState({
    resourceState: "spent",
    beaconPlaced: true,
    beaconCellX: 1,
    beaconCellZ: 4,
    cyclePhase: "first-dawn",
    phaseUpdate: 0,
    nightOutcome: "defeated",
  });
  store.setStableEntityState(
    ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID,
    serializeArchiveFirstNightPersistentState(terminal),
  );
  store.setStableEntityState(encounterStateKey(FIRST_NIGHT_DEFINITION.id), {
    ...store.getStableEntityState(encounterStateKey(FIRST_NIGHT_DEFINITION.id)),
    defeatPositionX: FIRST_NIGHT_DEFINITION.bodyCenterBounds.max.x,
  });

  const result = loadArchiveFirstNightPersistentState(store);
  assert.equal(result.status, "quarantined");
  assert.equal(result.encounterTruth.firstNightDefeated, false);
  assert.ok(result.error.issues.includes("first-dawn-equivalence"));
  assert.ok(result.error.issues.includes("night-defeat-equivalence"));
});
