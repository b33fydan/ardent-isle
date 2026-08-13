// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  ENCOUNTER_TIMING,
  GroundedEncounterController,
  resolveEnemyContactThreat,
} from "../src/combat/index.ts";
import { CINDER_ROAD_ENCOUNTER } from "../src/world/cinderRoadEncounter.ts";

const ENTRY = CINDER_ROAD_ENCOUNTER.reset;
const OUTSIDE = Object.freeze({ x: -20, y: 6, z: -15 });

function runner(persisted = null) {
  const controller = new GroundedEncounterController(CINDER_ROAD_ENCOUNTER, persisted);
  let update = 0;
  return {
    controller,
    get update() { return update; },
    frame({
      playerPosition = ENTRY,
      playerActionState = "Grounded",
      resident = true,
      intents = [],
    } = {}) {
      const threat = controller.planThreat({
        fixedUpdate: update,
        playerPosition,
        playerActionState,
        resident,
      });
      const resolved = typeof intents === "function" ? intents(threat) : intents;
      const step = controller.commit({ threat, playerPosition, intents: resolved });
      update += 1;
      return { threat, step };
    },
  };
}

function advanceToPhase(run, phase, limit = 500) {
  for (let index = 0; index < limit; index += 1) {
    if (run.controller.snapshot().enemy.phase === phase) return;
    run.frame();
  }
  assert.fail(`did not reach ${phase}`);
}

function strikeIntent(threat, sequenceId, stepIndex = 1) {
  const enemy = threat.enemy;
  return Object.freeze({
    kind: "player-strike",
    fixedUpdate: threat.fixedUpdate,
    sequenceId,
    stepIndex,
    origin: Object.freeze({
      x: enemy.position.x - enemy.facing.x,
      y: enemy.position.y,
      z: enemy.position.z - enemy.facing.z,
    }),
    lockedFacing: enemy.facing,
  });
}

function clearHitstop(run, playerPosition = OUTSIDE) {
  while (run.controller.snapshot().hitstopRemainingUpdates > 0) {
    run.frame({ playerPosition });
  }
}

test("only a Grounded resident entry triggers aggro and Alert lasts exactly 18 updates", () => {
  const run = runner();
  assert.equal(run.controller.snapshot().enemy.phase, "Dormant");
  assert.equal(run.frame({ playerActionState: "Falling" }).threat.entryEligible, false);
  assert.equal(run.frame({ resident: false }).threat.entryEligible, false);
  assert.equal(run.frame({ playerPosition: OUTSIDE }).threat.entryEligible, false);

  const aggro = run.frame();
  assert.equal(aggro.threat.entryEligible, true);
  assert.equal(aggro.step.snapshot.enemy.phase, "Alert");
  assert.equal(aggro.step.snapshot.enemy.phaseUpdate, 0);
  assert.deepEqual(aggro.step.events.map((event) => event.kind), [
    "encounter-aggro",
    "enemy-phase-changed",
  ]);

  for (let index = 0; index < ENCOUNTER_TIMING.alertUpdates - 1; index += 1) {
    run.frame();
  }
  assert.equal(run.controller.snapshot().enemy.phase, "Alert");
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 17);
  run.frame();
  assert.equal(run.controller.snapshot().enemy.phase, "Approach");
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 0);
});

test("Approach is deterministic at 1.60 units/second and remains on the half-open court", () => {
  const left = runner();
  const right = runner();
  left.frame();
  right.frame();
  advanceToPhase(left, "Approach");
  advanceToPhase(right, "Approach");

  const before = left.controller.snapshot().enemy.position;
  const leftFrame = left.frame({ playerPosition: { x: 100, y: 8, z: 100 } });
  const rightFrame = right.frame({ playerPosition: { x: 100, y: 8, z: 100 } });
  const after = leftFrame.step.snapshot.enemy.position;
  assert.ok(Math.abs(Math.hypot(after.x - before.x, after.z - before.z) - 1.6 / 60) < 1e-12);
  assert.equal(JSON.stringify(leftFrame), JSON.stringify(rightFrame));

  for (let index = 0; index < 400; index += 1) {
    const a = left.frame({ playerPosition: { x: 100, y: 8, z: 100 } });
    const b = right.frame({ playerPosition: { x: 100, y: 8, z: 100 } });
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  }
  const enemy = left.controller.snapshot().enemy;
  const bounds = CINDER_ROAD_ENCOUNTER.bodyCenterBounds;
  assert.ok(enemy.position.x >= bounds.min.x && enemy.position.x < bounds.max.x);
  assert.ok(enemy.position.z >= bounds.min.z && enemy.position.z < bounds.max.z);
  assert.equal(enemy.position.y, CINDER_ROAD_ENCOUNTER.floorY);
});

test("Telegraph is 42 updates, exposes the ward only at 6..35, and Active contacts once at update 2", () => {
  const run = runner();
  run.frame();
  advanceToPhase(run, "Telegraph");
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 0);

  const socketUpdates = [];
  let attackStarted = null;
  while (run.controller.snapshot().enemy.phase === "Telegraph") {
    const frame = run.frame();
    if (frame.threat.combatSocket) socketUpdates.push(frame.threat.combatSocket.telegraphUpdate);
    attackStarted = frame.step.events.find((event) => event.kind === "enemy-attack-started") ?? attackStarted;
  }
  assert.deepEqual(socketUpdates, Array.from({ length: 30 }, (_, index) => index + 6));
  assert.ok(attackStarted);
  assert.equal(run.controller.snapshot().enemy.phase, "Active");
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 0);
  assert.equal(run.controller.snapshot().enemy.attackSequenceId, 1);

  assert.equal(run.frame().threat.enemyContact, null);
  assert.equal(run.frame().threat.enemyContact, null);
  const contact = run.frame({
    playerPosition: OUTSIDE,
    intents: (threat) => [resolveEnemyContactThreat(threat, OUTSIDE, false, 3)],
  });
  assert.equal(contact.threat.enemyContact?.activeUpdate, 2);
  assert.deepEqual(contact.step.events.map((event) => [event.kind, event.outcome]), [
    ["enemy-contact", "miss"],
  ]);
  assert.equal(contact.step.snapshot.enemy.contactConsumed, true);
  assert.equal(contact.step.snapshot.enemy.phaseUpdate, 3);
  assert.equal(run.frame().threat.enemyContact, null);
  assert.equal(run.frame().threat.enemyContact, null);
  run.frame();
  assert.equal(run.controller.snapshot().enemy.phase, "Recovery");
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 0);
});

test("player damage is active-only, one per swing, and freezes enemy truth for exactly two future updates", () => {
  const run = runner();
  run.frame();
  const before = run.controller.snapshot();
  const damaged = run.frame({
    playerPosition: { x: -31.5, y: 8, z: -29.5 },
    intents: (threat) => [strikeIntent(threat, 1)],
  });
  assert.deepEqual(damaged.step.events.map((event) => event.kind), ["enemy-damaged"]);
  assert.equal(damaged.step.snapshot.enemy.health, 2);
  assert.equal(damaged.step.snapshot.enemy.phase, "Alert");
  assert.equal(damaged.step.snapshot.enemy.phaseUpdate, before.enemy.phaseUpdate);
  assert.equal(damaged.step.snapshot.hitstopRemainingUpdates, 2);

  const heldPosition = damaged.step.snapshot.enemy.position;
  const firstFreeze = run.frame({ playerPosition: OUTSIDE });
  assert.deepEqual(firstFreeze.step.snapshot.enemy.position, heldPosition);
  assert.equal(firstFreeze.step.snapshot.enemy.phaseUpdate, 0);
  assert.equal(firstFreeze.step.snapshot.hitstopRemainingUpdates, 1);
  const secondFreeze = run.frame({ playerPosition: OUTSIDE });
  assert.equal(secondFreeze.step.snapshot.enemy.phaseUpdate, 0);
  assert.equal(secondFreeze.step.snapshot.hitstopRemainingUpdates, 0);
  run.frame({ playerPosition: OUTSIDE });
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 1);

  const duplicate = run.frame({
    playerPosition: { x: -31.5, y: 8, z: -29.5 },
    intents: (threat) => [strikeIntent(threat, 1)],
  });
  assert.equal(duplicate.step.snapshot.enemy.health, 2);
  assert.deepEqual(duplicate.step.events, []);
});

test("Telegraph blocks primary damage and a matching socket interrupt staggers without pull or damage", () => {
  const run = runner();
  run.frame();
  advanceToPhase(run, "Telegraph");
  const wardBlock = run.frame({
    intents: (threat) => [strikeIntent(threat, 7)],
  });
  assert.deepEqual(wardBlock.step.events.map((event) => event.kind), ["ward-block"]);
  assert.equal(wardBlock.step.snapshot.enemy.health, 3);
  assert.equal(wardBlock.step.snapshot.hitstopRemainingUpdates, 0);

  while (run.controller.snapshot().enemy.phaseUpdate < 6) run.frame();
  const before = run.controller.snapshot().enemy;
  const interrupted = run.frame({
    intents: (threat) => {
      assert.ok(threat.combatSocket);
      return [{
        kind: "grapple-interrupt",
        fixedUpdate: threat.fixedUpdate,
        attemptId: 41,
        targetId: threat.combatSocket.id,
        targetDigest: threat.combatSocket.digest,
      }];
    },
  });
  const interruptEvent = interrupted.step.events.find((event) => event.kind === "grapple-interrupt");
  assert.ok(interruptEvent);
  assert.equal(interruptEvent.attemptId, 41);
  assert.equal(interrupted.step.snapshot.enemy.phase, "Staggered");
  assert.equal(interrupted.step.snapshot.enemy.phaseUpdate, 0);
  assert.equal(interrupted.step.snapshot.enemy.health, before.health);
  assert.deepEqual(interrupted.step.snapshot.enemy.position, before.position);
  assert.equal(interrupted.step.snapshot.combatSocket, null);
  assert.equal(interrupted.step.snapshot.hitstopRemainingUpdates, 3);

  for (const remaining of [2, 1, 0]) {
    const frozen = run.frame();
    assert.equal(frozen.step.snapshot.enemy.phase, "Staggered");
    assert.equal(frozen.step.snapshot.enemy.phaseUpdate, 0);
    assert.equal(frozen.step.snapshot.hitstopRemainingUpdates, remaining);
  }
  run.frame();
  assert.equal(run.controller.snapshot().enemy.phaseUpdate, 1);
});

test("Active contact is consumed on invulnerability and a simultaneous hit suppresses an outgoing strike", () => {
  const hitRun = runner();
  hitRun.frame();
  advanceToPhase(hitRun, "Active");
  hitRun.frame();
  hitRun.frame();
  const enemy = hitRun.controller.snapshot().enemy;
  const player = {
    x: enemy.position.x + enemy.facing.x,
    y: enemy.position.y,
    z: enemy.position.z + enemy.facing.z,
  };
  const hit = hitRun.frame({
    playerPosition: player,
    intents: (threat) => [
      resolveEnemyContactThreat(threat, player, false, 3),
      {
        kind: "player-strike",
        fixedUpdate: threat.fixedUpdate,
        sequenceId: 80,
        stepIndex: 1,
        origin: player,
        lockedFacing: { x: -enemy.facing.x, z: -enemy.facing.z },
      },
    ],
  });
  assert.deepEqual(hit.step.events.map((event) => [event.kind, event.outcome ?? event.reason]), [
    ["enemy-contact", "hit"],
    ["player-strike-miss", "hitstun-suppressed"],
  ]);
  assert.equal(hit.step.snapshot.enemy.health, 3);
  assert.equal(hit.step.snapshot.enemy.contactConsumed, true);

  const dodgeRun = runner();
  dodgeRun.frame();
  advanceToPhase(dodgeRun, "Active");
  dodgeRun.frame();
  dodgeRun.frame();
  const dodgeEnemy = dodgeRun.controller.snapshot().enemy;
  const dodgePlayer = {
    x: dodgeEnemy.position.x + dodgeEnemy.facing.x,
    y: dodgeEnemy.position.y,
    z: dodgeEnemy.position.z + dodgeEnemy.facing.z,
  };
  const dodged = dodgeRun.frame({
    playerPosition: dodgePlayer,
    intents: (threat) => [
      resolveEnemyContactThreat(threat, dodgePlayer, true, 3),
      {
        kind: "player-strike",
        fixedUpdate: threat.fixedUpdate,
        sequenceId: 81,
        stepIndex: 1,
        origin: dodgePlayer,
        lockedFacing: { x: -dodgeEnemy.facing.x, z: -dodgeEnemy.facing.z },
      },
    ],
  });
  assert.deepEqual(dodged.step.events.map((event) => [event.kind, event.outcome]), [
    ["enemy-contact", "invulnerable"],
    ["enemy-damaged", undefined],
  ]);
  assert.equal(dodged.step.snapshot.enemy.health, 2);
  assert.equal(dodged.step.snapshot.enemy.contactConsumed, true);
  assert.equal(dodged.step.snapshot.hitstopRemainingUpdates, 2);
});

test("Defeated persists by matching digest, stale persistence is quarantined, and reset is explicit", () => {
  const run = runner();
  run.frame();
  for (let hit = 1; hit <= 3; hit += 1) {
    const position = { x: -31.5, y: 8, z: -29.5 };
    const frame = run.frame({
      playerPosition: position,
      intents: (threat) => [strikeIntent(threat, 100 + hit)],
    });
    assert.equal(frame.step.snapshot.enemy.health, 3 - hit);
    clearHitstop(run, position);
  }
  assert.equal(run.controller.snapshot().enemy.phase, "Defeated");
  const persisted = run.controller.exportPersistentState();
  const encoded = JSON.stringify(persisted);
  const restored = runner(JSON.parse(encoded));
  assert.equal(restored.controller.snapshot().enemy.phase, "Defeated");
  assert.equal(restored.controller.snapshot().persistence.status, "matched");
  assert.deepEqual(restored.controller.exportPersistentState(), persisted);
  assert.deepEqual(restored.frame({ playerPosition: OUTSIDE }).step.events, []);

  const stale = runner({ ...persisted, definitionDigest: "cinder-court-v0:deadbeef" });
  assert.equal(stale.controller.snapshot().enemy.phase, "Dormant");
  assert.equal(stale.controller.snapshot().enemy.health, 3);
  assert.equal(stale.controller.snapshot().persistence.status, "quarantined");
  const quarantine = stale.frame({ playerPosition: OUTSIDE });
  assert.deepEqual(quarantine.step.events.map((event) => event.kind), ["persistence-quarantined"]);
  assert.equal(quarantine.step.events[0].storedDigest, "cinder-court-v0:deadbeef");
  assert.deepEqual(stale.frame({ playerPosition: OUTSIDE }).step.events, []);

  const reset = restored.frame({
    playerPosition: OUTSIDE,
    intents: (threat) => [{ kind: "player-zero-health-reset", fixedUpdate: threat.fixedUpdate }],
  });
  assert.equal(reset.step.snapshot.enemy.phase, "Alert");
  assert.equal(reset.step.snapshot.enemy.health, 3);
  assert.deepEqual(reset.step.events.map((event) => event.kind), [
    "enemy-phase-changed",
    "encounter-reset",
  ]);
});

test("threats are immutable/stale-safe and active contact requires exactly one matching PAC resolution", () => {
  const run = runner();
  const dormant = run.controller.planThreat({
    fixedUpdate: 0,
    playerPosition: OUTSIDE,
    playerActionState: "Grounded",
    resident: true,
  });
  assert.ok(Object.isFrozen(dormant));
  assert.ok(Object.isFrozen(dormant.enemy));
  run.controller.commit({ threat: dormant, playerPosition: OUTSIDE, intents: [] });
  assert.throws(
    () => run.controller.commit({ threat: dormant, playerPosition: OUTSIDE, intents: [] }),
    /stale/,
  );

  const contactRun = runner();
  contactRun.frame();
  advanceToPhase(contactRun, "Active");
  contactRun.frame();
  contactRun.frame();
  const threat = contactRun.controller.planThreat({
    fixedUpdate: contactRun.update,
    playerPosition: OUTSIDE,
    playerActionState: "Grounded",
    resident: true,
  });
  assert.ok(threat.enemyContact);
  assert.throws(
    () => contactRun.controller.commit({ threat, playerPosition: OUTSIDE, intents: [] }),
    /exactly one PAC resolution/,
  );
});
