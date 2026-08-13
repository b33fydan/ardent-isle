// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  COMBAT_RECEIPT_CAPACITY,
  COMBAT_RECEIPT_PREHISTORY_MS,
  COMBAT_RECEIPT_SETTLED_FRAMES,
  CombatReceiptLedger,
} from "../src/perf/CombatReceiptLedger.ts";

const ENCOUNTER = Object.freeze({
  id: "cinder-court",
  digest: "cinder-court-v1:a015d63f",
  enemyId: "cinder-court:watcher",
  ownerChunk: Object.freeze({ x: -3, z: -3 }),
});

const NO_EDGES = Object.freeze({
  primary: Object.freeze({ held: false, pressed: false, released: false }),
  dodge: Object.freeze({ held: false, pressed: false, released: false }),
  grapple: Object.freeze({ held: false, pressed: false, released: false }),
});

const CHUNKS = Object.freeze({
  active: Object.freeze(["-3:-3", "-2:-3", "-3:-3"]),
  desired: Object.freeze(["-4:-3", "-3:-3", "-2:-3"]),
  resident: Object.freeze(["-2:-3", "-3:-3", "-4:-3"]),
});

const INTEGRITY = Object.freeze({
  revision: 7,
  ownerChunkKey: "-3:-3",
  ownerResident: true,
  definitionDigest: ENCOUNTER.digest,
  inspectedRecordCount: 1,
  duplicateCount: 0,
  missingCount: 0,
  sourceOwnershipMismatchCount: 0,
  definitionMismatchCount: 0,
  metadataDigestMismatchCount: 0,
  geometryDigestMismatchCount: 0,
  residencyMismatchCount: 0,
  transformMismatchCount: 0,
});

const SOCKET = Object.freeze({
  kind: "fixed-combat-socket",
  id: "cinder-court:watcher:ward",
  encounterId: ENCOUNTER.id,
  encounterDigest: ENCOUNTER.digest,
  enemyId: ENCOUNTER.enemyId,
  digest: "combat-socket-v1:9e125b10",
  socket: Object.freeze({ x: -31.5, y: 9.35, z: -28.5 }),
  ownerChunk: ENCOUNTER.ownerChunk,
  maxRange: 7,
  minAimDot: 0.82,
  maximumSocketAbove: 8,
  maximumSocketBelow: 3,
  enabled: true,
  telegraphUpdate: 6,
  windowFirstUpdate: 6,
  windowLastUpdate: 35,
});

const HIT_VOLUME = Object.freeze({
  origin: Object.freeze({ x: -31.5, y: 8, z: -28.5 }),
  facing: Object.freeze({ x: 0, z: 1 }),
  forwardReach: 1.25,
  halfWidth: 0.6,
  minY: 8.1,
  maxY: 9.6,
});

function primeHistory(ledger, startMs = 0, frameCount = 20) {
  for (let index = 0; index < frameCount; index += 1) {
    ledger.noteRenderedFrame(startMs + index * 16.67, true);
  }
}

function begin(ledger, fixedUpdate = 20, timestampMs = 333.4, overrides = {}) {
  return ledger.beginEncounter({
    fixedUpdate,
    timestampMs,
    inputSource: "keyboard",
    edges: NO_EDGES,
    encounter: ENCOUNTER,
    aggroEvent: {
      kind: "encounter-aggro",
      encounterId: ENCOUNTER.id,
      definitionDigest: ENCOUNTER.digest,
      fixedUpdate,
      enemyId: ENCOUNTER.enemyId,
    },
    playerPhase: "Grounded",
    enemyPhase: "Alert",
    stateDigestBefore: `combat-state-before-${fixedUpdate}`,
    stateDigestAfter: `combat-state-after-${fixedUpdate}`,
    chunkSnapshot: CHUNKS,
    residentIntegrity: INTEGRITY,
    ...overrides,
  });
}

function finalizeAborted(ledger, id, fixedUpdate = 21, timestampMs = 350.07) {
  ledger.finalizeEncounter(id, {
    fixedUpdate,
    timestampMs,
    outcome: "aborted",
    reason: "test-close",
    finalStateDigest: `combat-final-${fixedUpdate}`,
  });
}

function settle(ledger, startMs, count = COMBAT_RECEIPT_SETTLED_FRAMES) {
  for (let index = 0; index < count; index += 1) {
    ledger.noteRenderedFrame(startMs + index * 16.67, true);
  }
}

test("runtime-owned receipt records closed combat, persistence, streaming, and performance truth", () => {
  const ledger = new CombatReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger);
  const mutableContactEvent = {
    kind: "enemy-contact",
    encounterId: ENCOUNTER.id,
    definitionDigest: ENCOUNTER.digest,
    fixedUpdate: 21,
    sourceId: ENCOUNTER.enemyId,
    sequenceId: 1,
    outcome: "hit",
    position: { x: -31.5, y: 8, z: -27.3 },
    healthBefore: 3,
    healthAfter: 2,
  };

  ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    input: {
      inputSource: "gamepad",
      edges: {
        primary: { held: true, pressed: true, released: false },
        dodge: { held: false, pressed: false, released: false },
        grapple: { held: true, pressed: true, released: false },
      },
    },
    playerPhases: ["AttackWindup", "AttackActive", "Hitstun"],
    enemyPhases: ["Approach", "Telegraph", "Active", "Staggered", "Defeated"],
    lockSocket: SOCKET,
    grappleAttempts: [{
      grappleReceiptId: "grapple-attempt-44",
      combatAttemptId: 7,
      socket: SOCKET,
    }],
    intents: [
      {
        kind: "player-strike",
        fixedUpdate: 21,
        sequenceId: 3,
        stepIndex: 1,
        origin: { x: -31.5, y: 8, z: -27.4 },
        lockedFacing: { x: 0, z: -1 },
      },
      {
        kind: "enemy-contact-resolution",
        fixedUpdate: 21,
        sourceId: ENCOUNTER.enemyId,
        sequenceId: 1,
        outcome: "hit",
        position: { x: -31.5, y: 8, z: -27.3 },
        healthBefore: 3,
        healthAfter: 2,
      },
      {
        kind: "grapple-interrupt",
        fixedUpdate: 21,
        attemptId: 7,
        targetId: SOCKET.id,
        targetDigest: SOCKET.digest,
      },
      { kind: "player-zero-health-reset", fixedUpdate: 21 },
    ],
    events: [
      {
        kind: "enemy-phase-changed",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        enemyId: ENCOUNTER.enemyId,
        from: "Alert",
        to: "Approach",
      },
      {
        kind: "enemy-attack-started",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        sourceId: ENCOUNTER.enemyId,
        sequenceId: 1,
      },
      mutableContactEvent,
      {
        kind: "player-strike-miss",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        targetId: ENCOUNTER.enemyId,
        sequenceId: 2,
        stepIndex: 1,
        reason: "outside-volume",
      },
      {
        kind: "enemy-damaged",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        targetId: ENCOUNTER.enemyId,
        sequenceId: 3,
        stepIndex: 1,
        position: { x: -31.5, y: 8, z: -28.5 },
        healthBefore: 1,
        healthAfter: 0,
      },
      {
        kind: "ward-block",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        targetId: ENCOUNTER.enemyId,
        sequenceId: 4,
        stepIndex: 2,
      },
      {
        kind: "grapple-interrupt",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        enemyId: ENCOUNTER.enemyId,
        attemptId: 7,
        targetId: SOCKET.id,
        targetDigest: SOCKET.digest,
      },
      {
        kind: "encounter-reset",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        reason: "player-zero-health",
      },
      {
        kind: "persistence-quarantined",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        storedDigest: "cinder-court-v0:old",
      },
      {
        kind: "enemy-defeated",
        encounterId: ENCOUNTER.id,
        definitionDigest: ENCOUNTER.digest,
        fixedUpdate: 21,
        enemyId: ENCOUNTER.enemyId,
      },
    ],
    attacks: [
      {
        kind: "player-primary",
        sourceId: "player",
        targetId: ENCOUNTER.enemyId,
        sequenceId: 3,
        stepIndex: 1,
        lockedFacing: { x: 0, z: -1 },
        hitVolume: HIT_VOLUME,
      },
      {
        kind: "enemy-close-strike",
        sourceId: ENCOUNTER.enemyId,
        targetId: "player",
        sequenceId: 1,
        stepIndex: null,
        lockedFacing: { x: 0, z: 1 },
        hitVolume: HIT_VOLUME,
      },
    ],
    hits: [
      {
        sourceId: ENCOUNTER.enemyId,
        targetId: "player",
        sequenceId: 1,
        stepIndex: null,
        hitVolume: HIT_VOLUME,
        result: "damage",
        dodgeInvulnerable: false,
        healthBefore: 3,
        healthAfter: 2,
      },
      {
        sourceId: ENCOUNTER.enemyId,
        targetId: "player",
        sequenceId: 2,
        stepIndex: null,
        hitVolume: HIT_VOLUME,
        result: "invulnerable",
        dodgeInvulnerable: true,
        healthBefore: 2,
        healthAfter: 2,
      },
      {
        sourceId: "player",
        targetId: ENCOUNTER.enemyId,
        sequenceId: 4,
        stepIndex: 2,
        hitVolume: HIT_VOLUME,
        result: "ward-block",
        dodgeInvulnerable: false,
        healthBefore: 1,
        healthAfter: 1,
      },
    ],
    chunkSnapshots: [{ stage: "defeat", snapshot: CHUNKS }],
    residentIntegrity: [
      { stage: "defeat", snapshot: { ...INTEGRITY, revision: 8 } },
      { stage: "beforeUnload", snapshot: { ...INTEGRITY, revision: 9 } },
      { stage: "afterReload", snapshot: { ...INTEGRITY, revision: 10 } },
    ],
    stateTransitions: [{ before: "combat-state-after-20", after: "combat-state-after-21" }],
    defeatStateDigest: "combat-state-defeated",
    reloadComparison: {
      beforeUnload: "combat-state-defeated",
      afterReload: "combat-state-defeated",
    },
    timingSamples: [
      { name: "targetQuery", milliseconds: 0.1 },
      { name: "targetQuery", milliseconds: 0.3 },
      { name: "grappleUpdate", milliseconds: 0.2 },
      { name: "actionUpdate", milliseconds: 0.4 },
      { name: "encounterUpdate", milliseconds: 0.5 },
      { name: "renderSubmit", milliseconds: 0.6 },
      { name: "workerBuild", milliseconds: 0.7 },
      { name: "mainThreadCommit", milliseconds: 0.8 },
      { name: "collision", milliseconds: 0.05 },
    ],
    resourceSamples: [{
      frame: { fps: 59.8, p95Ms: 18.2, framesOver25Ms: 0 },
      renderer: { calls: 46, triangles: 12_500, geometries: 12, textures: 0 },
      scene: { objects: 92, visibleInstances: 2_100, liveMaterials: 4 },
      chunks: { active: 25, desired: 49, resident: 49 },
      collision: { queries: 14, corrections: 1, milliseconds: 0.05 },
    }],
    continuityFailures: ["court-edge-gap-observed"],
    errors: ["test-evidence-only"],
  });
  mutableContactEvent.position.x = 999;

  ledger.finalizeEncounter(id, {
    fixedUpdate: 22,
    timestampMs: 366.74,
    outcome: "defeated",
    finalStateDigest: "combat-state-defeated",
  });
  settle(ledger, 383.41);

  const snapshot = ledger.getLedger();
  const receipt = snapshot.receipts[0];
  assert.equal(snapshot.status, "runtime-owned");
  assert.equal(snapshot.capacity, 16);
  assert.equal(snapshot.requestedPrehistoryMs, 250);
  assert.equal(snapshot.requiredSettledFrames, 30);
  assert.equal(snapshot.completedCount, 1);
  assert.equal(snapshot.activeEncounterReceiptId, null);
  assert.equal(receipt.id, "combat-encounter-1");
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.prehistory.status, "complete");
  assert.ok(receipt.prehistory.coveredMs >= COMBAT_RECEIPT_PREHISTORY_MS);
  assert.equal(receipt.frameWindow.status, "completed");
  assert.equal(
    receipt.frameWindow.frameSampleCount,
    receipt.prehistory.frameCount + COMBAT_RECEIPT_SETTLED_FRAMES,
  );
  assert.equal(receipt.settledFrames, 30);
  assert.deepEqual(receipt.fixedUpdates, { started: 20, lastUpdated: 22, finalized: 22 });
  assert.deepEqual(receipt.timestamps, { aggro: 333.4, lastUpdated: 366.74, finalized: 366.74 });
  assert.deepEqual(receipt.encounter, ENCOUNTER);
  assert.equal(receipt.inputSamples.length, 2);
  assert.equal(receipt.inputSamples[1].inputSource, "gamepad");
  assert.equal(receipt.phases.player.at(-1).phase, "Hitstun");
  assert.equal(receipt.phases.enemy.at(-1).phase, "Defeated");
  assert.equal(receipt.intents.length, 4);
  assert.equal(receipt.events.length, 11, "aggro plus every closed event kind");
  assert.equal(receipt.events.find((event) => event.kind === "enemy-contact").position.x, -31.5);
  assert.equal(receipt.attacks.length, 2);
  assert.equal(receipt.hits.length, 3);
  assert.equal(receipt.hits[1].dodgeInvulnerable, true);
  assert.equal(receipt.hits[2].result, "ward-block");
  assert.equal(receipt.socket.digest, SOCKET.digest);
  assert.deepEqual(receipt.grappleAttempts.map((attempt) => ({
    grappleReceiptId: attempt.grappleReceiptId,
    combatAttemptId: attempt.combatAttemptId,
  })), [{ grappleReceiptId: "grapple-attempt-44", combatAttemptId: 7 }]);
  assert.deepEqual(receipt.chunks.aggro.active, ["-2:-3", "-3:-3"]);
  assert.deepEqual(receipt.chunks.defeat.resident, ["-2:-3", "-3:-3", "-4:-3"]);
  assert.equal(receipt.residentIntegrity.aggro.revision, 7);
  assert.equal(receipt.residentIntegrity.afterReload.revision, 10);
  assert.equal(receipt.stateDigests.transitions.length, 2);
  assert.equal(receipt.stateDigests.defeat, "combat-state-defeated");
  assert.deepEqual(receipt.stateDigests.reload, {
    beforeUnload: "combat-state-defeated",
    afterReload: "combat-state-defeated",
    equal: true,
  });
  assert.equal(receipt.timings.targetQuery.sampleCount, 2);
  assert.equal(receipt.timings.targetQuery.thresholdMs, 0.25);
  assert.equal(receipt.timings.targetQuery.overThresholdCount, 1);
  assert.equal(receipt.timings.encounterUpdate.p95, 0.5);
  assert.equal(receipt.resourceSamples[0].renderer.calls, 46);
  assert.equal(receipt.continuityFailures[0].message, "court-edge-gap-observed");
  assert.equal(receipt.errors[0].message, "test-evidence-only");
  assert.deepEqual(receipt.outcome, {
    kind: "defeated",
    reason: null,
    finalStateDigest: "combat-state-defeated",
    finalizedAtMs: 366.74,
  });
  assert.doesNotThrow(() => JSON.stringify(snapshot));

  snapshot.receipts[0].events.length = 0;
  snapshot.receipts[0].chunks.aggro.active.length = 0;
  assert.equal(ledger.getLedger().receipts[0].events.length, 11, "event snapshot is defensive");
  assert.equal(ledger.getLedger().receipts[0].chunks.aggro.active.length, 2, "nested snapshot is defensive");
});

test("settlement requires exactly 30 contiguous true render frames and false resets the tail", () => {
  const ledger = new CombatReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger);
  finalizeAborted(ledger, id);

  settle(ledger, 366.74, 10);
  ledger.noteRenderedFrame(533.44, false);
  assert.equal(ledger.getLedger().receipts[0].settledFrames, 0);
  settle(ledger, 550.11, 29);
  assert.equal(ledger.getLedger().receipts[0].status, "settling");
  ledger.noteRenderedFrame(1_033.54, true);

  let receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.settledFrames, 30);
  assert.equal(receipt.completedAtRenderedFrame, ledger.getLedger().renderedFrames);
  assert.equal(receipt.frameWindow.completedAtMs, 1_033.54);
  assert.equal(
    receipt.frameWindow.samples.filter((sample) => sample.settledResidentStable === false).length,
    1,
  );
  const completedSampleCount = receipt.frameWindow.frameSampleCount;
  ledger.noteRenderedFrame(1_050.21, false);
  receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.frameWindow.frameSampleCount, completedSampleCount, "no frame after exact completion is retained");
  assert.equal(receipt.settledFrames, 30);
});

test("startup prehistory shortfall is explicit and never extrapolated", () => {
  const ledger = new CombatReceiptLedger();
  primeHistory(ledger, 0, 5);
  const id = begin(ledger, 5, 83.35);
  finalizeAborted(ledger, id, 6, 100.02);
  settle(ledger, 116.69);

  const receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.prehistory.status, "startup-shortfall");
  assert.equal(receipt.prehistory.windowStartedAtMs, 0);
  assert.equal(receipt.prehistory.coveredMs, 83.35);
  assert.equal(receipt.prehistory.frameCount, 5);
  assert.equal(receipt.frameWindow.samples[0].intervalMs, null);
});

test("encounter, socket, grapple, chunk, resident, and state truth is set once", () => {
  const ledger = new CombatReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger);
  const lockUpdate = {
    fixedUpdate: 21,
    timestampMs: 350.07,
    lockSocket: SOCKET,
    grappleAttempts: [{
      grappleReceiptId: "grapple-attempt-1",
      combatAttemptId: 1,
      socket: SOCKET,
    }],
    chunkSnapshots: [{ stage: "defeat", snapshot: CHUNKS }],
    residentIntegrity: [{ stage: "defeat", snapshot: { ...INTEGRITY, revision: 8 } }],
    stateTransitions: [{ before: "combat-state-after-20", after: "combat-state-after-21" }],
    defeatStateDigest: "defeated-digest",
    reloadComparison: { beforeUnload: "defeated-digest", afterReload: "defeated-digest" },
  };
  ledger.updateEncounter(id, lockUpdate);
  assert.doesNotThrow(() => ledger.updateEncounter(id, lockUpdate), "identical evidence replay is idempotent");

  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    lockSocket: { ...SOCKET, digest: "combat-socket-v1:changed" },
  }), /already locked/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    grappleAttempts: [{
      grappleReceiptId: "grapple-attempt-changed",
      combatAttemptId: 1,
      socket: SOCKET,
    }],
  }), /already recorded/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    chunkSnapshots: [{ stage: "defeat", snapshot: { ...CHUNKS, active: ["-3:-3"] } }],
  }), /already recorded/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    residentIntegrity: [{ stage: "defeat", snapshot: { ...INTEGRITY, revision: 99 } }],
  }), /already recorded/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    stateTransitions: [{ before: "changed", after: "changed" }],
  }), /already recorded/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    reloadComparison: { beforeUnload: "changed", afterReload: "changed" },
  }), /already recorded/);

  const receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.socket.digest, SOCKET.digest);
  assert.equal(receipt.grappleAttempts.length, 1);
  assert.deepEqual(receipt.chunks.defeat.active, ["-2:-3", "-3:-3"]);
  assert.equal(receipt.residentIntegrity.defeat.revision, 8);
  assert.deepEqual(receipt.stateDigests.reload, {
    beforeUnload: "defeated-digest",
    afterReload: "defeated-digest",
    equal: true,
  });
});

test("capacity retains 16 receipts and preserves the pinned benchmark", () => {
  const ledger = new CombatReceiptLedger();
  let now = 0;
  primeHistory(ledger, now);
  now = 333.4;

  for (let encounter = 0; encounter < COMBAT_RECEIPT_CAPACITY; encounter += 1) {
    const id = begin(ledger, encounter * 2, now);
    finalizeAborted(ledger, id, encounter * 2 + 1, now + 1);
    settle(ledger, now + 2);
    now += 700;
  }
  const idsBeforeInvalidBegin = ledger.getLedger().receipts.map((receipt) => receipt.id);
  assert.throws(() => begin(ledger, 99, now, { inputSource: "none" }), /Unknown production/);
  assert.deepEqual(
    ledger.getLedger().receipts.map((receipt) => receipt.id),
    idsBeforeInvalidBegin,
    "an invalid begin cannot prune valid completed evidence",
  );
  ledger.setBenchmarkEncounter("combat-encounter-1");

  const extra = begin(ledger, 100, now);
  finalizeAborted(ledger, extra, 101, now + 1);
  settle(ledger, now + 2);
  let snapshot = ledger.getLedger();
  assert.equal(snapshot.receiptCount, 16);
  assert.equal(snapshot.benchmarkEncounterReceiptId, "combat-encounter-1");
  assert.ok(snapshot.receipts.some((receipt) => receipt.id === "combat-encounter-1"));
  assert.ok(!snapshot.receipts.some((receipt) => receipt.id === "combat-encounter-2"));
  assert.equal(snapshot.receipts.at(-1).id, "combat-encounter-17");

  ledger.setBenchmarkEncounter(null);
  now += 700;
  const next = begin(ledger, 102, now);
  finalizeAborted(ledger, next, 103, now + 1);
  settle(ledger, now + 2);
  snapshot = ledger.getLedger();
  assert.equal(snapshot.receiptCount, 16);
  assert.ok(!snapshot.receipts.some((receipt) => receipt.id === "combat-encounter-1"));
  assert.equal(snapshot.receipts.at(-1).id, "combat-encounter-18");
});

test("capacity never erases active or settling evidence", () => {
  const ledger = new CombatReceiptLedger();
  primeHistory(ledger);
  for (let index = 0; index < COMBAT_RECEIPT_CAPACITY; index += 1) {
    const now = 333.4 + index * 2;
    const id = begin(ledger, index * 2, now);
    finalizeAborted(ledger, id, index * 2 + 1, now + 1);
  }
  assert.equal(ledger.getLedger().settlingCount, 16);
  assert.throws(() => begin(ledger, 100, 500), /capacity is full/);
  assert.equal(ledger.getLedger().receiptCount, 16);
});

test("invalid lifecycle, chronology, identity, health, and JSON evidence fails transactionally", () => {
  const ledger = new CombatReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger);
  assert.throws(() => begin(ledger, 21, 350.07), /still active/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 19,
    timestampMs: 350.07,
  }), /regressed/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 300,
  }), /regressed/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    input: { inputSource: "none", edges: NO_EDGES },
  }), /Unknown production combat input source/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    playerPhases: ["Invented"],
  }), /Unknown combat player phase/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    events: [{
      kind: "enemy-contact",
      encounterId: "other",
      definitionDigest: ENCOUNTER.digest,
      fixedUpdate: 21,
      sourceId: ENCOUNTER.enemyId,
      sequenceId: 1,
      outcome: "hit",
      position: { x: 0, y: 0, z: 0 },
      healthBefore: 3,
      healthAfter: 2,
    }],
  }), /identity does not match/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    hits: [{
      sourceId: ENCOUNTER.enemyId,
      targetId: "player",
      sequenceId: 1,
      stepIndex: null,
      hitVolume: HIT_VOLUME,
      result: "damage",
      dodgeInvulnerable: false,
      healthBefore: 3,
      healthAfter: 3,
    }],
  }), /invalid health delta/);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    events: [{
      kind: "enemy-contact",
      encounterId: ENCOUNTER.id,
      definitionDigest: ENCOUNTER.digest,
      fixedUpdate: 21,
      sourceId: ENCOUNTER.enemyId,
      sequenceId: 1,
      outcome: "miss",
      position: { x: Number.NaN, y: 0, z: 0 },
      healthBefore: 3,
      healthAfter: 3,
    }],
  }), /must be finite/);
  assert.throws(() => ledger.finalizeEncounter(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    outcome: "defeated",
    finalStateDigest: "defeated",
  }), /requires its defeat chunk snapshot/);
  assert.throws(() => ledger.setBenchmarkEncounter("missing"), /Unknown/);

  let receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.fixedUpdates.lastUpdated, 20, "failed updates do not partially advance truth");
  assert.equal(receipt.events.length, 1, "failed updates do not partially append evidence");
  assert.equal(receipt.hits.length, 0);

  finalizeAborted(ledger, id);
  assert.throws(() => ledger.updateEncounter(id, {
    fixedUpdate: 22,
    timestampMs: 366.74,
  }), /not active/);
  assert.throws(() => ledger.noteRenderedFrame(100, true), /monotonic/);
  receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.status, "settling");
});
