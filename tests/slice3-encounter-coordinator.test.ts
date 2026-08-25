// @ts-nocheck -- Node strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { ArchiveFirstNightController } from "../src/archive/ArchiveFirstNightController.ts";
import { Slice3EncounterCoordinator } from "../src/combat/index.ts";
import { ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST } from "../src/world/archiveFirstNight.ts";
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  CINDER_ROAD_ENCOUNTER,
  FIRST_NIGHT_DEFINITION,
} from "../src/world/index.ts";

const CINDER_PLAYER = Object.freeze({ x: -31.5, y: 8, z: -25.5 });
const NIGHT_PLAYER = Object.freeze({ x: 1.5, y: 5, z: 5.5 });

function encounterPersistence(definition, defeated = false) {
  return Object.freeze({
    version: 2,
    encounterId: definition.id,
    definitionDigest: definition.digest,
    defeated,
    defeatPositionX: defeated ? definition.enemy.spawn.x : null,
    defeatPositionY: defeated ? definition.enemy.spawn.y : null,
    defeatPositionZ: defeated ? definition.enemy.spawn.z : null,
    defeatFacingX: defeated ? definition.enemy.facing.x : null,
    defeatFacingZ: defeated ? definition.enemy.facing.z : null,
  });
}

function archiveState({
  resourceState = "locked",
  beaconPlaced = false,
  beaconCellX = null,
  beaconCellZ = null,
  cyclePhase = "day",
  phaseUpdate = 0,
  nightOutcome = "pending",
} = {}) {
  return Object.freeze({
    version: 1,
    definitionDigest: ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
    resourceState,
    beaconPlaced,
    beaconCellX,
    beaconCellZ,
    cyclePhase,
    phaseUpdate,
    nightOutcome,
  });
}

const LOCKED_DAY = archiveState();
const AVAILABLE_DAY = archiveState({ resourceState: "available" });
const NIGHT = archiveState({
  resourceState: "spent",
  beaconPlaced: true,
  beaconCellX: 0,
  beaconCellZ: 3,
  cyclePhase: "night",
});
const FIRST_DAWN = archiveState({
  resourceState: "spent",
  beaconPlaced: true,
  beaconCellX: 0,
  beaconCellZ: 3,
  cyclePhase: "first-dawn",
  nightOutcome: "defeated",
});

function coordinator({
  cinderPersistence = null,
  firstNightPersistence = null,
  archive = LOCKED_DAY,
} = {}) {
  return new Slice3EncounterCoordinator({
    cinderPersistence,
    firstNightPersistence,
    archiveState: archive,
  });
}

function planCinder(value, fixedUpdate, overrides = {}) {
  return value.plan({
    fixedUpdate,
    archiveState: LOCKED_DAY,
    playerPosition: CINDER_PLAYER,
    playerActionState: "Grounded",
    lockedGrappleTargetId: null,
    cinderEvidence: CINDER_ROAD_ENCOUNTER,
    firstNightEvidence: FIRST_NIGHT_DEFINITION,
    ...overrides,
  });
}

function planNight(value, fixedUpdate, overrides = {}) {
  return value.plan({
    fixedUpdate,
    archiveState: NIGHT,
    playerPosition: NIGHT_PLAYER,
    playerActionState: "Grounded",
    lockedGrappleTargetId: null,
    cinderEvidence: CINDER_ROAD_ENCOUNTER,
    firstNightEvidence: FIRST_NIGHT_DEFINITION,
    ...overrides,
  });
}

function commit(value, plan, { playerPosition, intents = [], groundingPulse = null } = {}) {
  return value.commit({
    plan,
    playerPosition: playerPosition ?? (
      plan.selectedKind === "cinder" ? CINDER_PLAYER : NIGHT_PLAYER
    ),
    intents,
    groundingPulse,
  });
}

function strikeIntent(threat, sequenceId) {
  return Object.freeze({
    kind: "player-strike",
    fixedUpdate: threat.fixedUpdate,
    sequenceId,
    stepIndex: 1,
    origin: Object.freeze({
      x: threat.enemy.position.x - threat.enemy.facing.x,
      y: threat.enemy.position.y,
      z: threat.enemy.position.z - threat.enemy.facing.z,
    }),
    lockedFacing: threat.enemy.facing,
  });
}

test("Cinder is the only selectable initial encounter and missing evidence yields canonical inert truth", () => {
  const value = coordinator();
  const seed = value.presentationSeed();
  assert.equal(seed.kind, "cinder");
  assert.strictEqual(seed.definition, CINDER_ROAD_ENCOUNTER);
  assert.equal(seed.snapshot.encounterId, CINDER_ROAD_ENCOUNTER.id);
  assert.equal(seed.snapshot.enemy.phase, "Dormant");
  assert.equal(Object.isFrozen(seed), true);
  const missing = planCinder(value, 0, { cinderEvidence: null });
  assert.deepEqual(missing.actionFrame, { kind: "inert", fixedUpdate: 0 });
  assert.equal(missing.lifecycle, "cinder");
  assert.equal(missing.selectedKind, null);
  assert.equal(missing.presentation, null);
  assert.equal(value.snapshot().instantiatedNonterminal, "cinder");
  assert.equal(Object.isFrozen(missing), true);
  assert.equal(Object.isFrozen(missing.actionFrame), true);
  commit(value, missing);

  const selected = planCinder(value, 1);
  assert.equal(selected.actionFrame.kind, "encounter");
  assert.equal(selected.selectedKind, "cinder");
  assert.strictEqual(selected.selectedDefinition, CINDER_ROAD_ENCOUNTER);
  assert.equal(selected.actionFrame.restoreHealth, undefined);

  const replacement = planCinder(value, 2);
  assert.throws(() => commit(value, selected), /stale|superseded/);
  const committed = commit(value, replacement);
  assert.deepEqual(committed.events.map((event) => event.kind), [
    "encounter-aggro",
    "enemy-phase-changed",
  ]);
  assert.throws(() => commit(value, replacement), /stale|already/);
});

test("a committed Cinder defeat closes selection into interlude without instantiating First Night", () => {
  const value = coordinator();
  let update = 0;
  commit(value, planCinder(value, update));
  update += 1;
  let terminal = null;

  for (let sequenceId = 1; sequenceId <= 3; sequenceId += 1) {
    for (let guard = 0; guard < 240; guard += 1) {
      const plan = planCinder(value, update);
      const threat = plan.actionFrame.threat;
      const canStrike = threat.enemy.phase === "Approach" && !threat.hitstopActive;
      const result = commit(value, plan, {
        intents: canStrike ? [strikeIntent(threat, sequenceId)] : [],
      });
      update += 1;
      if (canStrike) {
        if (sequenceId === 3) terminal = result;
        break;
      }
      if (guard === 239) assert.fail("Cinder never reached a vulnerable Approach update");
    }
  }

  assert.ok(terminal);
  assert.equal(terminal.lifecycle, "interlude");
  assert.equal(terminal.terminalPersistentState.defeated, true);
  assert.equal(terminal.terminalPersistentState.encounterId, CINDER_ROAD_ENCOUNTER.id);
  assert.deepEqual(value.snapshot(), {
    lifecycle: "interlude",
    instantiatedNonterminal: null,
    restoreHealthPending: false,
    cinderTerminalPersistence: terminal.terminalPersistentState,
    firstNightTerminalPersistence: null,
  });

  const interlude = value.plan({
    fixedUpdate: update,
    archiveState: AVAILABLE_DAY,
    playerPosition: NIGHT_PLAYER,
    playerActionState: "Grounded",
    lockedGrappleTargetId: null,
    cinderEvidence: CINDER_ROAD_ENCOUNTER,
    firstNightEvidence: FIRST_NIGHT_DEFINITION,
  });
  assert.deepEqual(interlude.actionFrame, { kind: "inert", fixedUpdate: update });
  assert.equal(interlude.presentation.kind, "cinder");
  assert.equal(interlude.presentation.terminal, true);
  assert.equal(value.snapshot().instantiatedNonterminal, null);
  commit(value, interlude);
});

test("First Night instantiates only on the exact qualifying Night pre-update and restores once", () => {
  const value = coordinator({
    cinderPersistence: encounterPersistence(CINDER_ROAD_ENCOUNTER, true),
    archive: NIGHT,
  });
  assert.equal(value.snapshot().lifecycle, "first-night");

  const rejected = [
    { playerActionState: "Seeking" },
    { lockedGrappleTargetId: "retrieval-span:anchor" },
    { playerPosition: { x: 4, y: 5, z: 5.5 } },
    { firstNightEvidence: null },
  ];
  for (let update = 0; update < rejected.length; update += 1) {
    const plan = planNight(value, update, rejected[update]);
    assert.equal(plan.actionFrame.kind, "inert");
    assert.equal(plan.selectedKind, null);
    assert.equal(value.snapshot().instantiatedNonterminal, null);
    commit(value, plan);
  }

  const first = planNight(value, 4);
  assert.equal(first.selectedKind, "first-night");
  assert.equal(first.actionFrame.kind, "encounter");
  assert.deepEqual(first.actionFrame.restoreHealth, {
    kind: "restore-health",
    fixedUpdate: 4,
    sourceId: FIRST_NIGHT_DEFINITION.id,
    sourceDigest: FIRST_NIGHT_DEFINITION.digest,
  });
  assert.deepEqual(first.actionFrame.threat.groundingPulseAttempt, {
    sourceId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
    sourceDigest: ARCHIVE_THRESHOLD_DEFINITION.digest,
    sourcePosition: { x: 0.5, y: 5, z: 3.5 },
    radius: 2.75,
    attemptId: 1,
    spent: false,
  });
  const firstCommit = commit(value, first);
  assert.deepEqual(firstCommit.events.map((event) => event.kind), [
    "encounter-aggro",
    "enemy-phase-changed",
  ]);
  assert.equal(value.snapshot().restoreHealthPending, false);

  const next = planNight(value, 5);
  assert.equal(next.actionFrame.kind, "encounter");
  assert.equal(next.actionFrame.restoreHealth, undefined);
  commit(value, next);
});

test("the coordinator forwards one validated Beacon pulse through the selected First Night controller", () => {
  const value = coordinator({
    cinderPersistence: encounterPersistence(CINDER_ROAD_ENCOUNTER, true),
    archive: NIGHT,
  });
  const pulsePlayer = Object.freeze({ x: 0.5, y: 5, z: 4.5 });
  let update = 0;
  let pulseResult = null;
  for (let guard = 0; guard < 300; guard += 1) {
    const plan = planNight(value, update, { playerPosition: pulsePlayer });
    const threat = plan.actionFrame.threat;
    const attempt = threat.groundingPulseAttempt;
    const inRange = attempt !== undefined
      && Math.hypot(
        threat.enemy.position.x - attempt.sourcePosition.x,
        threat.enemy.position.z - attempt.sourcePosition.z,
      ) <= attempt.radius;
    const canPulse = inRange
      && (threat.enemy.phase === "Approach" || threat.enemy.phase === "Telegraph");
    const groundingPulse = canPulse ? Object.freeze({
      kind: "grounding-pulse",
      fixedUpdate: update,
      attemptId: attempt.attemptId,
      sourceId: attempt.sourceId,
      sourceDigest: attempt.sourceDigest,
      sourcePosition: attempt.sourcePosition,
      radius: attempt.radius,
      targetId: threat.enemy.id,
      targetDigest: threat.definitionDigest,
    }) : null;
    const result = commit(value, plan, { playerPosition: pulsePlayer, groundingPulse });
    update += 1;
    if (canPulse) {
      pulseResult = result;
      break;
    }
  }
  assert.ok(pulseResult);
  assert.deepEqual(pulseResult.events.map((event) => event.kind), [
    "grounding-pulse",
    "enemy-phase-changed",
  ]);
  assert.equal(pulseResult.selectedSnapshot.enemy.phase, "Staggered");
  assert.equal(pulseResult.selectedSnapshot.enemy.health, 3);
  assert.equal(pulseResult.selectedSnapshot.groundingPulseAttempt.spent, true);
});

test("a PAC zero-health reset suppresses an archive pulse planned earlier in the same update", () => {
  const value = coordinator({
    cinderPersistence: encounterPersistence(CINDER_ROAD_ENCOUNTER, true),
    archive: NIGHT,
  });
  const archive = new ArchiveFirstNightController({
    resourceState: "spent",
    beaconPlaced: true,
    beaconCellX: 0,
    beaconCellZ: 3,
    cyclePhase: "night",
    phaseUpdate: 0,
    nightOutcome: "pending",
  });
  const pulsePlayer = Object.freeze({ x: 0.5, y: 5, z: 4.5 });
  let update = 0;
  let resetResult = null;
  let preplannedPulse = null;

  for (let guard = 0; guard < 300; guard += 1) {
    const plan = planNight(value, update, { playerPosition: pulsePlayer });
    const threat = plan.actionFrame.threat;
    const groundingPulse = archive.planGroundingPulse({ fixedUpdate: update, threat });
    if (groundingPulse === null) {
      commit(value, plan, { playerPosition: pulsePlayer });
      update += 1;
      continue;
    }

    preplannedPulse = groundingPulse;
    resetResult = commit(value, plan, {
      playerPosition: pulsePlayer,
      intents: [Object.freeze({
        kind: "player-zero-health-reset",
        fixedUpdate: update,
      })],
      groundingPulse,
    });
    break;
  }

  assert.ok(preplannedPulse, "archive truth should pre-plan a legal pulse before PAC resolves");
  assert.ok(resetResult, "the later PAC reset should commit without a pulse/reset conflict");
  assert.equal(resetResult.events.some((event) => event.kind === "grounding-pulse"), false);
  assert.equal(resetResult.events.at(-1).kind, "encounter-reset");
  assert.equal(resetResult.events.at(-1).reason, "player-zero-health");
  assert.equal(resetResult.selectedSnapshot.enemy.phase, "Alert");
  assert.equal(resetResult.selectedSnapshot.enemy.health, 3);
  assert.deepEqual(resetResult.selectedSnapshot.enemy.position, FIRST_NIGHT_DEFINITION.enemy.spawn);
  assert.deepEqual(resetResult.selectedSnapshot.groundingPulseAttempt, {
    sourceId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
    sourceDigest: ARCHIVE_THRESHOLD_DEFINITION.digest,
    sourcePosition: { x: 0.5, y: 5, z: 3.5 },
    radius: ARCHIVE_THRESHOLD_DEFINITION.beacon.pulseRadius,
    attemptId: 2,
    spent: false,
  });
});

test("First Night defeat exports terminal persistence and complete remains inert with defeated presentation", () => {
  const value = coordinator({
    cinderPersistence: encounterPersistence(CINDER_ROAD_ENCOUNTER, true),
    archive: NIGHT,
  });
  let update = 0;
  let terminal = null;

  for (let sequenceId = 1; sequenceId <= 3; sequenceId += 1) {
    for (let guard = 0; guard < 300; guard += 1) {
      const plan = planNight(value, update);
      const threat = plan.actionFrame.threat;
      const canStrike = threat.enemy.phase === "Telegraph" && !threat.hitstopActive;
      const result = commit(value, plan, {
        intents: canStrike ? [strikeIntent(threat, sequenceId)] : [],
      });
      update += 1;
      if (canStrike) {
        if (sequenceId === 3) terminal = result;
        break;
      }
      if (guard === 299) assert.fail("First Night never reached Telegraph");
    }
  }

  assert.ok(terminal);
  assert.equal(terminal.lifecycle, "complete");
  assert.equal(terminal.terminalPersistentState.encounterId, FIRST_NIGHT_DEFINITION.id);
  assert.equal(terminal.terminalPersistentState.defeated, true);
  assert.equal(value.snapshot().instantiatedNonterminal, null);

  const complete = value.plan({
    fixedUpdate: update,
    archiveState: FIRST_DAWN,
    playerPosition: NIGHT_PLAYER,
    playerActionState: "Grounded",
    lockedGrappleTargetId: null,
    cinderEvidence: CINDER_ROAD_ENCOUNTER,
    firstNightEvidence: FIRST_NIGHT_DEFINITION,
  });
  assert.deepEqual(complete.actionFrame, { kind: "inert", fixedUpdate: update });
  assert.equal(complete.presentation.kind, "first-night");
  assert.equal(complete.presentation.terminal, true);
  commit(value, complete);
});

test("complete load creates terminal evidence only and invalid cross-record scalar truth is rejected", () => {
  const cinder = encounterPersistence(CINDER_ROAD_ENCOUNTER, true);
  const firstNight = encounterPersistence(FIRST_NIGHT_DEFINITION, true);
  const value = coordinator({
    cinderPersistence: cinder,
    firstNightPersistence: firstNight,
    archive: FIRST_DAWN,
  });
  assert.deepEqual(value.snapshot(), {
    lifecycle: "complete",
    instantiatedNonterminal: null,
    restoreHealthPending: false,
    cinderTerminalPersistence: cinder,
    firstNightTerminalPersistence: firstNight,
  });

  const plan = value.plan({
    fixedUpdate: 0,
    archiveState: FIRST_DAWN,
    playerPosition: NIGHT_PLAYER,
    playerActionState: "Grounded",
    lockedGrappleTargetId: null,
    cinderEvidence: CINDER_ROAD_ENCOUNTER,
    firstNightEvidence: FIRST_NIGHT_DEFINITION,
  });
  assert.equal(plan.selectedKind, null);
  assert.equal(plan.presentation.kind, "first-night");
  commit(value, plan);

  assert.throws(
    () => coordinator({ cinderPersistence: cinder, archive: LOCKED_DAY }),
    /invalid archive scalar state/,
  );
  assert.throws(
    () => coordinator({
      cinderPersistence: cinder,
      firstNightPersistence: firstNight,
      archive: NIGHT,
    }),
    /invalid archive scalar state/,
  );
});

test("a quarantined archive record loads terminal encounter evidence without applying scalar state", () => {
  const value = new Slice3EncounterCoordinator({
    cinderPersistence: encounterPersistence(CINDER_ROAD_ENCOUNTER, true),
    firstNightPersistence: null,
    archiveState: null,
  });
  assert.equal(value.snapshot().lifecycle, "interlude");
  assert.equal(value.snapshot().instantiatedNonterminal, null);
  assert.equal(value.presentationSeed().kind, "cinder");
  assert.equal(value.presentationSeed().snapshot.enemy.defeated, true);
});
