// @ts-nocheck -- Node strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { GroundedEncounterController } from "../src/combat/index.ts";
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  FIRST_NIGHT_DEFINITION,
} from "../src/world/archiveFirstNight.ts";
import {
  CINDER_ROAD_ENCOUNTER,
  CINDER_ROAD_ENCOUNTER_DIGEST,
} from "../src/world/cinderRoadEncounter.ts";

const PLAYER = Object.freeze({ x: 1.5, y: 5, z: 5.5 });
const BEACON_AUTHORITY = Object.freeze({
  sourceId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
  sourceDigest: ARCHIVE_THRESHOLD_DEFINITION.digest,
  sourcePosition: PLAYER,
  radius: ARCHIVE_THRESHOLD_DEFINITION.beacon.pulseRadius,
});

function runner({
  definition = FIRST_NIGHT_DEFINITION,
  authority = BEACON_AUTHORITY,
} = {}) {
  const controller = new GroundedEncounterController(definition, null, authority);
  let fixedUpdate = 0;
  return {
    controller,
    get fixedUpdate() { return fixedUpdate; },
    frame({ playerPosition = PLAYER, intents = [], groundingPulse = null, resident = true } = {}) {
      const threat = controller.planThreat({
        fixedUpdate,
        playerPosition,
        playerActionState: "Grounded",
        resident,
      });
      const resolvedIntents = typeof intents === "function" ? intents(threat) : intents;
      const resolvedPulse = typeof groundingPulse === "function"
        ? groundingPulse(threat)
        : groundingPulse;
      const step = controller.commit({
        threat,
        playerPosition,
        intents: resolvedIntents,
        groundingPulse: resolvedPulse,
      });
      fixedUpdate += 1;
      return { threat, step };
    },
  };
}

function advanceToPulseRange(run) {
  for (let guard = 0; guard < 240; guard += 1) {
    const enemy = run.controller.snapshot().enemy;
    if (
      (enemy.phase === "Approach" || enemy.phase === "Telegraph")
      && Math.hypot(enemy.position.x - PLAYER.x, enemy.position.z - PLAYER.z)
        <= BEACON_AUTHORITY.radius
    ) return;
    run.frame();
  }
  assert.fail("Prowler did not enter the authored Beacon range");
}

function advanceToPhase(run, phase) {
  for (let guard = 0; guard < 240; guard += 1) {
    if (run.controller.snapshot().enemy.phase === phase) return;
    run.frame();
  }
  assert.fail(`Prowler did not enter ${phase}`);
}

function pulseIntent(threat, overrides = {}) {
  const attempt = threat.groundingPulseAttempt;
  assert.ok(attempt);
  return Object.freeze({
    kind: "grounding-pulse",
    fixedUpdate: threat.fixedUpdate,
    attemptId: attempt.attemptId,
    sourceId: attempt.sourceId,
    sourceDigest: attempt.sourceDigest,
    sourcePosition: attempt.sourcePosition,
    radius: attempt.radius,
    targetId: threat.enemy.id,
    targetDigest: threat.definitionDigest,
    ...overrides,
  });
}

function strikeIntent(threat, sequenceId = 1) {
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

test("nullable socket removes Prowler ward truth while Cinder canonical digest stays exact", () => {
  assert.equal(CINDER_ROAD_ENCOUNTER_DIGEST, "cinder-court-v1:a015d63f");
  assert.equal(CINDER_ROAD_ENCOUNTER.enemy.grappleSocketHeight, 1.35);
  assert.equal(FIRST_NIGHT_DEFINITION.enemy.grappleSocketHeight, null);

  const prowler = runner({ authority: null });
  advanceToPhase(prowler, "Telegraph");
  while (prowler.controller.snapshot().enemy.phase === "Telegraph") {
    const frame = prowler.frame();
    assert.equal(frame.threat.combatSocket, null);
    assert.equal(frame.step.snapshot.combatSocket, null);
  }

  const noPulseControl = runner({ authority: null });
  for (let sequenceId = 1; sequenceId <= 3; sequenceId += 1) {
    advanceToPhase(noPulseControl, "Telegraph");
    const damaged = noPulseControl.frame({
      intents: (threat) => [strikeIntent(threat, sequenceId)],
    });
    assert.equal(damaged.step.events.some((event) => event.kind === "ward-block"), false);
    assert.equal(damaged.step.snapshot.enemy.health, 3 - sequenceId);
    while (noPulseControl.controller.snapshot().hitstopRemainingUpdates > 0) {
      noPulseControl.frame();
    }
  }
  assert.equal(noPulseControl.controller.snapshot().enemy.phase, "Defeated");
});

test("Grounding pulse resolves before a same-update strike with zero pulse damage and movement", () => {
  const run = runner();
  advanceToPulseRange(run);
  const before = run.controller.snapshot().enemy;
  const committed = run.frame({
    groundingPulse: (threat) => pulseIntent(threat),
    intents: (threat) => [strikeIntent(threat, 7)],
  });

  assert.deepEqual(committed.step.events.map((event) => event.kind), [
    "grounding-pulse",
    "enemy-phase-changed",
    "enemy-damaged",
  ]);
  const pulse = committed.step.events[0];
  assert.equal(pulse.healthBefore, before.health);
  assert.equal(pulse.healthAfter, before.health);
  assert.deepEqual(pulse.targetPosition, before.position);
  assert.deepEqual(committed.step.snapshot.enemy.position, before.position);
  assert.equal(committed.step.snapshot.enemy.health, before.health - 1);
  assert.equal(committed.step.snapshot.enemy.phase, "Staggered");
  assert.equal(committed.step.snapshot.enemy.phaseUpdate, 0);
  assert.equal(committed.step.snapshot.groundingPulseAttempt.spent, true);
});

test("Grounding pulse validates source, target, range, phase, and current attempt", () => {
  const cases = [
    ["source ID", { sourceId: "wrong-source" }, /source/],
    ["source digest", { sourceDigest: "wrong-digest" }, /source/],
    ["source position", { sourcePosition: { x: 2.5, y: 5, z: 5.5 } }, /source/],
    ["radius", { radius: 9 }, /source/],
    ["target ID", { targetId: "wrong-target" }, /target/],
    ["target digest", { targetDigest: "wrong-target-digest" }, /target/],
    ["attempt", { attemptId: 99 }, /attempt/],
  ];
  for (const [label, overrides, expected] of cases) {
    const run = runner();
    advanceToPulseRange(run);
    assert.throws(
      () => run.frame({ groundingPulse: (threat) => pulseIntent(threat, overrides) }),
      expected,
      label,
    );
  }

  const alert = runner();
  alert.frame(); // Dormant -> Alert.
  assert.throws(
    () => alert.frame({ groundingPulse: (threat) => pulseIntent(threat) }),
    /Approach or Telegraph/,
  );

  const outOfRange = runner({
    authority: {
      ...BEACON_AUTHORITY,
      sourcePosition: { x: 1.5, y: 5, z: 2.5 },
    },
  });
  advanceToPhase(outOfRange, "Approach");
  assert.throws(
    () => outOfRange.frame({ groundingPulse: (threat) => pulseIntent(threat) }),
    /outside the authored Beacon radius/,
  );
});

test("one pulse is available per attempt and player reset deterministically rearms the next attempt", () => {
  const run = runner();
  advanceToPulseRange(run);
  const first = run.frame({ groundingPulse: (threat) => pulseIntent(threat) });
  assert.equal(first.step.snapshot.groundingPulseAttempt.attemptId, 1);
  assert.equal(first.step.snapshot.groundingPulseAttempt.spent, true);

  const reset = run.frame({
    intents: (threat) => [{ kind: "player-zero-health-reset", fixedUpdate: threat.fixedUpdate }],
  });
  assert.equal(reset.step.snapshot.enemy.phase, "Alert");
  assert.deepEqual(reset.step.snapshot.enemy.position, FIRST_NIGHT_DEFINITION.enemy.spawn);
  assert.equal(reset.step.snapshot.enemy.health, 3);
  assert.equal(reset.step.snapshot.groundingPulseAttempt.attemptId, 2);
  assert.equal(reset.step.snapshot.groundingPulseAttempt.spent, false);

  advanceToPulseRange(run);
  const second = run.frame({ groundingPulse: (threat) => pulseIntent(threat) });
  assert.equal(second.step.snapshot.groundingPulseAttempt.attemptId, 2);
  assert.equal(second.step.snapshot.groundingPulseAttempt.spent, true);

  const duplicateThreat = run.controller.planThreat({
    fixedUpdate: run.fixedUpdate,
    playerPosition: PLAYER,
    playerActionState: "Grounded",
    resident: true,
  });
  assert.throws(
    () => run.controller.commit({
      threat: duplicateThreat,
      playerPosition: PLAYER,
      intents: [],
      groundingPulse: pulseIntent(duplicateThreat),
    }),
    /already spent/,
  );

  const reloaded = runner();
  assert.deepEqual(reloaded.controller.snapshot().groundingPulseAttempt, {
    ...BEACON_AUTHORITY,
    attemptId: 1,
    spent: false,
  });
});

test("warded Cinder cannot be configured with Grounding pulse authority", () => {
  assert.throws(
    () => new GroundedEncounterController(CINDER_ROAD_ENCOUNTER, null, BEACON_AUTHORITY),
    /warded encounter/,
  );
});
