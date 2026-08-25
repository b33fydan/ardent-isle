// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  ARCHIVE_LOOP_ACTION_CAPACITY,
  ARCHIVE_LOOP_FACT_CAPACITY,
  ARCHIVE_LOOP_INPUT_CAPACITY,
  ARCHIVE_LOOP_ISSUE_CAPACITY,
  ARCHIVE_LOOP_LONG_TASK_CAPACITY,
  ARCHIVE_LOOP_RECEIPT_PREHISTORY_MS,
  ARCHIVE_LOOP_RECEIPT_SETTLED_FRAMES,
  ARCHIVE_LOOP_RENDER_HISTORY_CAPACITY,
  ARCHIVE_LOOP_RESOURCE_CAPACITY,
  ARCHIVE_LOOP_TIMING_CAPACITY,
  ARCHIVE_LOOP_TRANSITION_CAPACITY,
  ArchiveLoopReceiptLedger,
  resolveArchiveReceiptRenderedAtMs,
} from "../src/perf/ArchiveLoopReceiptLedger.ts";

const WARD_FACT = Object.freeze({
  id: "cinder-court:ward-ember",
  digest: "ward-ember-v1:937a1eaf",
  owner: Object.freeze({ x: -3, z: -3 }),
  residentRevision: 7,
  valid: true,
  validationIssues: Object.freeze([]),
});

const CHUNKS = Object.freeze({
  active: Object.freeze(["0:0", "-1:0", "0:0"]),
  desired: Object.freeze(["1:0", "0:0", "-1:0"]),
  resident: Object.freeze(["-1:0", "0:0", "1:0"]),
  continuityFailures: 0,
});

function primeHistory(ledger, startMs = 0, count = 20, intervalMs = 16.67) {
  for (let index = 0; index < count; index += 1) {
    ledger.noteRenderedFrame({
      timestampMs: startMs + index * intervalMs,
      stable: true,
      stateDigest: "pre-reveal",
    });
  }
}

function begin(ledger, fixedUpdate = 20, timestampMs = 333.4) {
  ledger.beginAtWardEmberReveal({
    fixedUpdate,
    timestampMs,
    stateDigest: "archive-state:available",
    wardEmberFact: WARD_FACT,
    conservation: {
      resourceState: "available",
      availableCount: 1,
      carriedCount: 0,
      spentCount: 0,
    },
  });
}

function resources(fixedUpdate, timestampMs) {
  return {
    fixedUpdate,
    timestampMs,
    fps: 60,
    frameP95Ms: 18.3,
    framesOver25Ms: 0,
    rendererCalls: 44,
    triangles: 14_312,
    geometries: 63,
    textures: 1,
    sceneObjects: 92,
    visibleInstances: 32,
    liveMaterials: 4,
    activeChunks: 25,
    desiredChunks: 49,
    residentChunks: 49,
    collisionQueries: 3,
    collisionCorrections: 0,
  };
}

test("page-session receipt captures bounded full-loop truth and completes only at Dawn 240 plus 30 stable frames", () => {
  const ledger = new ArchiveLoopReceiptLedger("page-session-a");
  primeHistory(ledger);
  begin(ledger);
  ledger.recordBoundary({
    stage: "reveal",
    fixedUpdate: 20,
    timestampMs: 333.4,
    stateDigest: "archive-state:available",
    chunks: CHUNKS,
  });

  ledger.recordFact({
    id: "archive-threshold",
    digest: "archive-threshold-v1:7e16907b",
    owner: { x: 0, z: 0 },
    residentRevision: 8,
    valid: true,
    validationIssues: [],
  });
  ledger.recordFact({
    id: "archive-threshold:first-night",
    digest: "first-night-v1:1df916ed",
    owner: { x: 0, z: 0 },
    residentRevision: 8,
    valid: true,
    validationIssues: [],
  });
  ledger.recordCombatCrossReference({
    encounter: "cinder",
    encounterId: "cinder-court",
    definitionDigest: "cinder-court-v1:a015d63f",
    receiptId: "combat-attempt-1",
    outcome: "defeated",
  });
  ledger.recordCombatCrossReference({
    encounter: "first-night",
    encounterId: "archive-threshold:first-night",
    definitionDigest: "first-night-v1:1df916ed",
    receiptId: "combat-attempt-2",
    outcome: "defeated",
  });
  ledger.recordInput({
    fixedUpdate: 21,
    timestampMs: 350.07,
    source: "keyboard",
    edges: { held: true, pressed: true, released: false },
    targetId: WARD_FACT.id,
    result: "accepted",
    reason: null,
  });
  ledger.recordAction({
    fixedUpdate: 21,
    timestampMs: 350.07,
    kind: "collect",
    sourceId: "player",
    targetId: WARD_FACT.id,
    result: "carried",
  });
  ledger.recordTransition({
    fixedUpdate: 21,
    timestampMs: 350.07,
    kind: "resource",
    before: "available",
    after: "carried",
    detail: "production-KeyE",
  });
  ledger.recordConservation(21, 350.07, {
    resourceState: "carried",
    availableCount: 0,
    carriedCount: 1,
    spentCount: 0,
  });
  ledger.recordBoundary({
    stage: "collect",
    fixedUpdate: 21,
    timestampMs: 350.07,
    stateDigest: "archive-state:carried",
    chunks: CHUNKS,
  });
  ledger.recordOwnerReload({
    fixedUpdate: 500,
    timestampMs: 8_000,
    ownerId: "cinder-court:ward-ember",
    beforeUnload: "archive-state:carried",
    afterReload: "archive-state:carried",
    equal: true,
  });
  ledger.recordTiming({
    fixedUpdate: 501,
    timestampMs: 8_016.67,
    name: "archiveLoopUpdate",
    milliseconds: 0.2,
  });
  ledger.recordTiming({
    fixedUpdate: 502,
    timestampMs: 8_033.34,
    name: "archiveLoopUpdate",
    milliseconds: 0.4,
  });
  ledger.recordResources(resources(502, 8_033.34));
  ledger.recordIssue({
    fixedUpdate: 502,
    timestampMs: 8_033.34,
    kind: "runtime",
    message: "fixture issue retained honestly",
  });
  ledger.recordLongTask({ timestampMs: 8_040, durationMs: 51, source: "fixture" });

  ledger.markFirstDawnFrozen({
    fixedUpdate: 5_000,
    timestampMs: 80_000,
    phaseUpdate: 240,
    stateDigest: "archive-state:first-dawn-240",
  });
  for (let index = 0; index < 10; index += 1) {
    ledger.noteRenderedFrame({
      timestampMs: 80_016.67 + index * 16.67,
      stable: true,
      stateDigest: "archive-state:first-dawn-240",
    });
  }
  ledger.noteRenderedFrame({
    timestampMs: 80_183.37,
    stable: false,
    stateDigest: "archive-state:first-dawn-240",
  });
  for (let index = 0; index < 29; index += 1) {
    ledger.noteRenderedFrame({
      timestampMs: 80_200.04 + index * 16.67,
      stable: true,
      stateDigest: "archive-state:first-dawn-240",
    });
  }
  assert.equal(ledger.getLedger().status, "settling");
  ledger.noteRenderedFrame({
    timestampMs: 80_683.47,
    stable: true,
    stateDigest: "archive-state:first-dawn-240",
  });

  const snapshot = ledger.getLedger();
  assert.equal(snapshot.ownership, "page-session-only");
  assert.equal(snapshot.pageSessionId, "page-session-a");
  assert.equal(snapshot.status, "completed");
  const receipt = snapshot.receipt;
  assert.equal(receipt.classification, "production-archive-loop");
  assert.equal(receipt.prehistory.status, "complete");
  assert.ok(receipt.prehistory.coveredMs >= ARCHIVE_LOOP_RECEIPT_PREHISTORY_MS);
  assert.equal(receipt.facts.length, 3);
  assert.equal(receipt.conservation.resourceState, "carried");
  assert.equal(receipt.conservation.valid, true);
  assert.deepEqual(receipt.combatCrossReferences.map(({ encounter }) => encounter), ["cinder", "first-night"]);
  assert.deepEqual(receipt.boundaries.map(({ stage }) => stage), ["reveal", "collect"]);
  assert.deepEqual(receipt.boundaries[0].chunks.active, ["-1:0", "0:0"]);
  assert.equal(receipt.ownerReload.equal, true);
  assert.equal(receipt.inputs.totalCount, 1);
  assert.equal(receipt.actions.totalCount, 1);
  assert.equal(receipt.transitions.records[0].kind, "resource");
  assert.equal(receipt.timingSummary.archiveLoopUpdate.count, 2);
  assert.equal(receipt.timingSummary.archiveLoopUpdate.mean, 0.30000000000000004);
  assert.equal(receipt.timingSummary.archiveLoopUpdate.retainedP95, 0.4);
  assert.equal(receipt.resources.records[0].triangles, 14_312);
  assert.equal(receipt.issues.records[0].kind, "runtime");
  assert.equal(receipt.longTasks.records[0].durationMs, 51);
  assert.equal(receipt.dawnSettlement.requiredFrames, ARCHIVE_LOOP_RECEIPT_SETTLED_FRAMES);
  assert.equal(receipt.dawnSettlement.contiguousStableFrames, 30);
  assert.equal(receipt.dawnSettlement.frames.length, 30);
  assert.equal(receipt.finalStateDigest, "archive-state:first-dawn-240");
  assert.doesNotThrow(() => JSON.stringify(snapshot));
  assert.ok(Object.isFrozen(snapshot));
  assert.ok(Object.isFrozen(receipt.inputs.records));
  assert.throws(() => receipt.inputs.records.push({}), TypeError);
});

test("all event streams retain exact declared caps while scalar accumulators disclose drops", () => {
  const ledger = new ArchiveLoopReceiptLedger("page-session-caps");
  primeHistory(ledger);
  begin(ledger);
  let fixedUpdate = 21;
  let timestampMs = 350.07;
  const next = () => {
    fixedUpdate += 1;
    timestampMs += 16.67;
  };

  for (let index = 0; index < ARCHIVE_LOOP_INPUT_CAPACITY + 3; index += 1) {
    ledger.recordInput({
      fixedUpdate,
      timestampMs,
      source: "keyboard",
      edges: { held: false, pressed: true, released: false },
      targetId: null,
      result: "rejected",
      reason: `reason-${index}`,
    });
    next();
  }
  for (let index = 0; index < ARCHIVE_LOOP_ACTION_CAPACITY + 3; index += 1) {
    ledger.recordAction({ fixedUpdate, timestampMs, kind: "fixture", sourceId: null, targetId: null, result: `result-${index}` });
    next();
  }
  for (let index = 0; index < ARCHIVE_LOOP_TRANSITION_CAPACITY + 3; index += 1) {
    ledger.recordTransition({ fixedUpdate, timestampMs, kind: "state-digest", before: `a-${index}`, after: `b-${index}`, detail: null });
    next();
  }
  for (let index = 0; index < ARCHIVE_LOOP_TIMING_CAPACITY + 3; index += 1) {
    ledger.recordTiming({ fixedUpdate, timestampMs, name: "interactionQuery", milliseconds: index / 100 });
    next();
  }
  for (let index = 0; index < ARCHIVE_LOOP_RESOURCE_CAPACITY + 3; index += 1) {
    ledger.recordResources(resources(fixedUpdate, timestampMs));
    next();
  }
  for (let index = 0; index < ARCHIVE_LOOP_ISSUE_CAPACITY + 3; index += 1) {
    ledger.recordIssue({ fixedUpdate, timestampMs, kind: "browser", message: `issue-${index}` });
    next();
  }
  for (let index = 0; index < ARCHIVE_LOOP_LONG_TASK_CAPACITY + 3; index += 1) {
    ledger.recordLongTask({ timestampMs: timestampMs + index, durationMs: 50 + index, source: `task-${index}` });
  }

  const receipt = ledger.getLedger().receipt;
  for (const [name, evidence, cap] of [
    ["inputs", receipt.inputs, ARCHIVE_LOOP_INPUT_CAPACITY],
    ["actions", receipt.actions, ARCHIVE_LOOP_ACTION_CAPACITY],
    ["transitions", receipt.transitions, ARCHIVE_LOOP_TRANSITION_CAPACITY],
    ["timings", receipt.timings, ARCHIVE_LOOP_TIMING_CAPACITY],
    ["resources", receipt.resources, ARCHIVE_LOOP_RESOURCE_CAPACITY],
    ["issues", receipt.issues, ARCHIVE_LOOP_ISSUE_CAPACITY],
    ["longTasks", receipt.longTasks, ARCHIVE_LOOP_LONG_TASK_CAPACITY],
  ]) {
    assert.equal(evidence.capacity, cap, name);
    assert.equal(evidence.records.length, cap, name);
    assert.equal(evidence.droppedCount, 3, name);
    assert.equal(evidence.totalCount, cap + 3, name);
  }
  assert.equal(receipt.timingSummary.interactionQuery.count, ARCHIVE_LOOP_TIMING_CAPACITY + 3);
  assert.equal(receipt.timingSummary.interactionQuery.retainedCount, ARCHIVE_LOOP_TIMING_CAPACITY);
  assert.equal(receipt.timingSummary.interactionQuery.droppedCount, 3);
});

test("fact evidence is current-by-ID and rejects unexpected unbounded definition growth", () => {
  const ledger = new ArchiveLoopReceiptLedger("page-session-facts");
  primeHistory(ledger);
  begin(ledger);
  ledger.recordFact({ ...WARD_FACT, residentRevision: 9 });
  assert.equal(ledger.getLedger().receipt.facts.length, 1);
  assert.equal(ledger.getLedger().receipt.facts[0].residentRevision, 9);
  for (let index = 1; index < ARCHIVE_LOOP_FACT_CAPACITY; index += 1) {
    ledger.recordFact({
      id: `fact-${index}`,
      digest: `digest-${index}`,
      owner: { x: 0, z: 0 },
      residentRevision: index,
      valid: true,
      validationIssues: [],
    });
  }
  assert.equal(ledger.getLedger().receipt.facts.length, ARCHIVE_LOOP_FACT_CAPACITY);
  assert.throws(() => ledger.recordFact({
    id: "fact-overflow",
    digest: "digest-overflow",
    owner: { x: 0, z: 0 },
    residentRevision: 99,
    valid: false,
    validationIssues: ["unexpected"],
  }), /capacity/);
});

test("startup prehistory and high-frequency render retention stay bounded and honest", () => {
  const short = new ArchiveLoopReceiptLedger("page-session-short");
  primeHistory(short, 0, 5);
  begin(short, 5, 83.35);
  const shortHistory = short.getLedger().receipt.prehistory;
  assert.equal(shortHistory.status, "startup-shortfall");
  assert.equal(shortHistory.coveredMs, 83.35);
  assert.equal(shortHistory.samples.length, 5);

  const fast = new ArchiveLoopReceiptLedger("page-session-fast");
  primeHistory(fast, 0, 300, 1);
  begin(fast, 300, 300);
  const fastHistory = fast.getLedger().receipt.prehistory;
  assert.equal(fastHistory.status, "complete");
  assert.ok(fastHistory.samples.length <= ARCHIVE_LOOP_RENDER_HISTORY_CAPACITY);
  assert.ok(fastHistory.coveredMs >= 250);
});

test("settlement requires exact Dawn update, matching digest, and contiguous stability", () => {
  const ledger = new ArchiveLoopReceiptLedger("page-session-settlement");
  primeHistory(ledger);
  begin(ledger);
  assert.throws(() => ledger.markFirstDawnFrozen({
    fixedUpdate: 100,
    timestampMs: 2_000,
    phaseUpdate: 239,
    stateDigest: "dawn",
  }), /update 240/);
  ledger.markFirstDawnFrozen({ fixedUpdate: 100, timestampMs: 2_000, phaseUpdate: 240, stateDigest: "dawn" });
  for (let index = 0; index < 29; index += 1) {
    ledger.noteRenderedFrame({ timestampMs: 2_016.67 + index * 16.67, stable: true, stateDigest: "dawn" });
  }
  ledger.noteRenderedFrame({ timestampMs: 2_500.1, stable: true, stateDigest: "different" });
  assert.equal(ledger.getLedger().receipt.dawnSettlement.contiguousStableFrames, 0);
  for (let index = 0; index < 30; index += 1) {
    ledger.noteRenderedFrame({ timestampMs: 2_516.77 + index * 16.67, stable: true, stateDigest: "dawn" });
  }
  assert.equal(ledger.getLedger().status, "completed");
  assert.throws(() => ledger.recordAction({
    fixedUpdate: 101,
    timestampMs: 3_100,
    kind: "late",
    sourceId: null,
    targetId: null,
    result: "late",
  }), /already completed/);
});

test("post-submit render time reconciles an older rAF clock with fixed-update receipt evidence", () => {
  const ledger = new ArchiveLoopReceiptLedger("page-session-render-clock");
  primeHistory(ledger);
  begin(ledger);
  ledger.recordTransition({
    fixedUpdate: 99,
    timestampMs: 2_000.4,
    kind: "cycle",
    before: "night",
    after: "first-dawn",
    detail: "night-defeated",
  });

  const olderRafTimestampMs = 2_000.1;
  assert.throws(() => ledger.markFirstDawnFrozen({
    fixedUpdate: 100,
    timestampMs: olderRafTimestampMs,
    phaseUpdate: 240,
    stateDigest: "dawn-clock",
  }), /timestamp regressed/);

  const renderedAtMs = resolveArchiveReceiptRenderedAtMs(
    olderRafTimestampMs,
    2_000.6,
  );
  assert.equal(renderedAtMs, 2_000.6);
  ledger.markFirstDawnFrozen({
    fixedUpdate: 100,
    timestampMs: renderedAtMs,
    phaseUpdate: 240,
    stateDigest: "dawn-clock",
  });
  for (let index = 0; index < ARCHIVE_LOOP_RECEIPT_SETTLED_FRAMES; index += 1) {
    ledger.noteRenderedFrame({
      timestampMs: renderedAtMs + index * 16.67,
      stable: true,
      stateDigest: "dawn-clock",
    });
  }
  assert.equal(ledger.getLedger().status, "completed");
});

test("invalid lifecycle, conservation, identity, clock, and session inputs fail explicitly", () => {
  assert.throws(() => new ArchiveLoopReceiptLedger(" "), /cannot be empty/);
  const ledger = new ArchiveLoopReceiptLedger("page-session-errors");
  assert.equal(ledger.getLedger().status, "idle");
  assert.equal(ledger.getLedger().receipt, null);
  assert.throws(() => ledger.recordFact(WARD_FACT), /has not begun/);
  primeHistory(ledger);
  begin(ledger);
  assert.throws(() => begin(ledger), /already began/);
  assert.throws(() => ledger.recordConservation(21, 350, {
    resourceState: "available",
    availableCount: 2,
    carriedCount: 0,
    spentCount: 0,
  }), /cannot exceed one/);
  assert.throws(() => ledger.recordAction({
    fixedUpdate: 19,
    timestampMs: 350,
    kind: "regressed",
    sourceId: null,
    targetId: null,
    result: "bad",
  }), /fixed update regressed/);
  assert.throws(() => ledger.recordFact({ ...WARD_FACT, id: " " }), /cannot be empty/);
  assert.equal("serialize" in ledger, false);
  assert.equal("fromSnapshot" in ArchiveLoopReceiptLedger, false);
});

test("a new page session begins empty and cannot inherit receipt completion", () => {
  const first = new ArchiveLoopReceiptLedger("page-session-one");
  primeHistory(first);
  begin(first);
  const serialized = JSON.stringify(first.getLedger());
  const second = new ArchiveLoopReceiptLedger("page-session-two");
  assert.equal(second.getLedger().status, "idle");
  assert.equal(second.getLedger().receipt, null);
  assert.notEqual(second.getLedger().pageSessionId, JSON.parse(serialized).pageSessionId);
});
