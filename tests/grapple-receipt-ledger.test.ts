// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  GRAPPLE_RECEIPT_CAPACITY,
  GRAPPLE_RECEIPT_PREHISTORY_MS,
  GRAPPLE_RECEIPT_SETTLED_FRAMES,
  GrappleReceiptLedger,
} from "../src/perf/GrappleReceiptLedger.ts";

const EDGES_PRESSED = Object.freeze({ held: true, pressed: true, released: false });
const EDGES_RELEASED = Object.freeze({ held: false, pressed: false, released: true });

function primeHistory(ledger, startMs = 0, frameCount = 20) {
  for (let index = 0; index < frameCount; index += 1) {
    ledger.noteRenderedFrame(startMs + index * 16.67, true);
  }
}

function begin(ledger, fixedUpdate, timestampMs) {
  return ledger.beginAttempt({
    fixedUpdate,
    timestampMs,
    inputSource: "keyboard",
    edges: EDGES_PRESSED,
    startPosition: { x: -20, y: 6, z: -15 },
    aim: { x: -Math.SQRT1_2, z: -Math.SQRT1_2 },
  });
}

function finalize(ledger, id, fixedUpdate, timestampMs, reason = "none") {
  ledger.finalizeAttempt(id, {
    fixedUpdate,
    timestampMs,
    finalPosition: { x: -26, y: 7, z: -19 },
    failureReason: reason,
  });
}

function settle(ledger, startMs, count = GRAPPLE_RECEIPT_SETTLED_FRAMES) {
  for (let index = 0; index < count; index += 1) {
    ledger.noteRenderedFrame(startMs + index * 16.67, true);
  }
}

test("runtime-owned attempt records complete truth and a literal 250ms-to-30-frame window", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  ledger.noteRenderedFrame(350.07, false);
  ledger.updateAttempt(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    inputSource: "keyboard",
    edges: { held: true, pressed: false, released: false },
    consideredAnchors: [
      { id: "span-return", rejectionReasons: ["outside-cone"] },
      { id: "span-far", rejectionReasons: [] },
    ],
    lockTarget: {
      selection: { anchorId: "span-far", score: [-9_800, 5_300, 0, "span-far"] },
      descriptorDigests: { target: "target-a", landing: "landing-a" },
    },
    phase: { phase: "fire", fixedUpdate: 21, timestampMs: 350.07 },
    sweepSamples: { cable: 18, player: 42 },
    anchorIntegrity: {
      inspectedRecordCount: 2,
      duplicateCount: 0,
      sourceOwnershipMismatchCount: 0,
      definitionMismatchCount: 0,
      digestMismatchCount: 0,
      residencyMismatchCount: 0,
      transformMismatchCount: 0,
    },
  });
  ledger.updateAttempt(id, {
    fixedUpdate: 23,
    phase: { phase: "latch", fixedUpdate: 23, timestampMs: 383.41 },
    chunkSnapshot: {
      phase: "latch",
      snapshot: {
        active: ["-3:-2", "-2:-2", "-3:-2"],
        desired: ["-2:-2", "-3:-2", "-4:-2"],
        resident: ["-4:-2", "-3:-2", "-2:-2"],
      },
    },
  });
  ledger.updateAttempt(id, {
    fixedUpdate: 24,
    phases: [{ phase: "pull", fixedUpdate: 24, timestampMs: 400.08 }],
  });
  ledger.updateAttempt(id, {
    fixedUpdate: 50,
    timestampMs: 833.5,
    edges: EDGES_RELEASED,
    phases: [
      { phase: "release", fixedUpdate: 50, timestampMs: 833.5 },
      { phase: "landing", fixedUpdate: 50, timestampMs: 833.5 },
    ],
    chunkSnapshot: {
      phase: "landing",
      snapshot: {
        active: ["-3:-2", "-2:-2"],
        desired: ["-4:-2", "-3:-2", "-2:-2"],
        resident: ["-2:-2", "-3:-2", "-4:-2"],
      },
    },
  });
  finalize(ledger, id, 51, 850.17);
  assert.equal(ledger.getLedger().settlingCount, 1);
  settle(ledger, 866.84);

  const snapshot = ledger.getLedger();
  assert.equal(snapshot.status, "runtime-owned");
  assert.equal(snapshot.capacity, 32);
  assert.equal(snapshot.requestedPrehistoryMs, 250);
  assert.equal(snapshot.requiredSettledFrames, 30);
  assert.equal(snapshot.completedCount, 1);
  assert.equal(snapshot.activeAttemptId, null);
  const receipt = snapshot.receipts[0];
  assert.equal(receipt.id, "grapple-attempt-1");
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.prehistory.status, "complete");
  assert.ok(receipt.prehistory.coveredMs >= GRAPPLE_RECEIPT_PREHISTORY_MS);
  assert.equal(receipt.frameWindow.status, "completed");
  assert.equal(
    receipt.frameWindow.frameSampleCount,
    receipt.prehistory.frameCount + 1 + GRAPPLE_RECEIPT_SETTLED_FRAMES,
  );
  assert.ok(receipt.frameWindow.intervalMs.p95 > 0);
  assert.ok(receipt.frameWindow.intervalMs.max >= receipt.frameWindow.intervalMs.p95);
  assert.equal(receipt.settledFrames, 30);
  assert.deepEqual(receipt.fixedUpdates, { started: 20, lastUpdated: 51, finalized: 51 });
  assert.deepEqual(receipt.player.final, { x: -26, y: 7, z: -19 });
  assert.equal(receipt.inputSamples.length, 3);
  assert.equal(receipt.inputSamples.at(-1).released, true);
  assert.deepEqual(receipt.consideredAnchors.map((anchor) => anchor.id), ["span-far", "span-return"]);
  assert.deepEqual(receipt.selection, {
    anchorId: "span-far",
    score: [-9_800, 5_300, 0, "span-far"],
  });
  assert.deepEqual(receipt.phases.fire, { fixedUpdate: 21, timestampMs: 350.07 });
  assert.deepEqual(receipt.phases.latch, { fixedUpdate: 23, timestampMs: 383.41 });
  assert.deepEqual(receipt.phases.pull, { fixedUpdate: 24, timestampMs: 400.08 });
  assert.deepEqual(receipt.phases.release, { fixedUpdate: 50, timestampMs: 833.5 });
  assert.deepEqual(receipt.phases.landing, { fixedUpdate: 50, timestampMs: 833.5 });
  assert.deepEqual(receipt.descriptorDigests, { target: "target-a", landing: "landing-a" });
  assert.deepEqual(receipt.sweepSamples, { cable: 18, player: 42 });
  assert.deepEqual(receipt.chunks.latch.active, ["-2:-2", "-3:-2"]);
  assert.deepEqual(receipt.chunks.landing.resident, ["-2:-2", "-3:-2", "-4:-2"]);
  assert.deepEqual(receipt.anchorIntegrity, {
    inspectedRecordCount: 2,
    duplicateCount: 0,
    sourceOwnershipMismatchCount: 0,
    definitionMismatchCount: 0,
    digestMismatchCount: 0,
    residencyMismatchCount: 0,
    transformMismatchCount: 0,
  });
  assert.deepEqual(receipt.outcome, {
    completionKind: "traversal",
    failureReason: "none",
    interruptionReason: null,
    finalizedAtMs: 850.17,
  });
  assert.doesNotThrow(() => JSON.stringify(snapshot));

  snapshot.receipts[0].consideredAnchors.length = 0;
  assert.equal(ledger.getLedger().receipts[0].consideredAnchors.length, 2, "snapshot is defensive");
});

test("settled tail is contiguous and resets when the action becomes active again", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  finalize(ledger, id, 21, 350.07, "no-candidate");

  settle(ledger, 366.74, 10);
  ledger.noteRenderedFrame(550.11, false);
  assert.equal(ledger.getLedger().receipts[0].settledFrames, 0);
  settle(ledger, 566.78, 29);
  assert.equal(ledger.getLedger().receipts[0].status, "settling");
  ledger.noteRenderedFrame(1_050.21, true);

  const receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.settledFrames, 30);
  assert.equal(receipt.frameWindow.samples.filter((sample) => sample.actionSettled === false).length, 1);
  assert.equal(receipt.frameWindow.completedAtMs, 1_050.21);
});

test("startup prehistory shortfall is explicit and never extrapolated", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger, 0, 5);
  const id = begin(ledger, 5, 83.35);
  finalize(ledger, id, 6, 100.02, "released-before-latch");
  settle(ledger, 116.69);

  const receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.prehistory.status, "startup-shortfall");
  assert.equal(receipt.prehistory.windowStartedAtMs, 0);
  assert.equal(receipt.prehistory.coveredMs, 83.35);
  assert.equal(receipt.prehistory.frameCount, 5);
  assert.equal(receipt.frameWindow.samples[0].intervalMs, null);
});

test("capacity retains exactly 32 latest receipts without erasing benchmark evidence", () => {
  const ledger = new GrappleReceiptLedger();
  let now = 0;
  primeHistory(ledger, now);
  now = 333.4;

  for (let attempt = 0; attempt < GRAPPLE_RECEIPT_CAPACITY; attempt += 1) {
    const id = begin(ledger, attempt * 2, now);
    finalize(ledger, id, attempt * 2 + 1, now + 1);
    settle(ledger, now + 2);
    now += 600;
  }
  ledger.setBenchmarkAttempt("grapple-attempt-1");

  const extra = begin(ledger, 100, now);
  finalize(ledger, extra, 101, now + 1);
  settle(ledger, now + 2);
  let snapshot = ledger.getLedger();
  assert.equal(snapshot.receiptCount, 32);
  assert.equal(snapshot.benchmarkAttemptId, "grapple-attempt-1");
  assert.ok(snapshot.receipts.some((receipt) => receipt.id === "grapple-attempt-1"));
  assert.ok(!snapshot.receipts.some((receipt) => receipt.id === "grapple-attempt-2"));
  assert.equal(snapshot.receipts.at(-1).id, "grapple-attempt-33");

  ledger.setBenchmarkAttempt(null);
  now += 600;
  const next = begin(ledger, 102, now);
  finalize(ledger, next, 103, now + 1);
  settle(ledger, now + 2);
  snapshot = ledger.getLedger();
  assert.equal(snapshot.receiptCount, 32);
  assert.ok(!snapshot.receipts.some((receipt) => receipt.id === "grapple-attempt-1"));
  assert.equal(snapshot.receipts.at(-1).id, "grapple-attempt-34");
});

test("invalid lifecycle, time order, and fixed-update regressions fail honestly", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  assert.throws(() => begin(ledger, 21, 350.07), /still active/);
  assert.throws(() => ledger.updateAttempt(id, { fixedUpdate: 19 }), /regressed/);
  assert.throws(() => ledger.updateAttempt(id, { edges: EDGES_RELEASED }), /require timestampMs/);
  assert.throws(() => ledger.updateAttempt(id, {
    lockTarget: {
      selection: { anchorId: "a", score: [0, 0, 0, "b"] },
      descriptorDigests: { target: "target", landing: "landing" },
    },
  }), /does not match/);
  assert.throws(() => ledger.updateAttempt(id, {
    consideredAnchors: [{ id: "a", rejectionReasons: ["invented-reason"] }],
  }), /Unknown grapple target rejection reason/);
  assert.throws(() => finalize(ledger, id, 19, 350.07), /regressed/);
  assert.throws(() => ledger.finalizeAttempt(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    finalPosition: { x: 0, y: 0, z: 0 },
    failureReason: "invented-reason",
  }), /Unknown grapple failure reason/);
  assert.throws(() => ledger.setBenchmarkAttempt("missing"), /Unknown/);

  finalize(ledger, id, 21, 350.07, "input-disabled");
  assert.throws(() => ledger.updateAttempt(id, { fixedUpdate: 22 }), /not active/);
  assert.throws(() => ledger.noteRenderedFrame(100, true), /monotonic/);
});

test("locked selection, descriptor digests, phases, and chunk snapshots are set once", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  const lockTarget = {
    selection: { anchorId: "span-far", score: [-9_800, 5_300, 0, "span-far"] },
    descriptorDigests: { target: "target-a", landing: "landing-a" },
  };
  const latch = {
    phase: "latch",
    snapshot: {
      active: ["-2:-2", "-3:-2"],
      desired: ["-3:-2", "-2:-2"],
      resident: ["-2:-2", "-3:-2"],
    },
  };
  ledger.updateAttempt(id, {
    fixedUpdate: 21,
    lockTarget,
    phases: [
      { phase: "fire", fixedUpdate: 21, timestampMs: 350.07 },
      { phase: "release", fixedUpdate: 21, timestampMs: 350.07 },
    ],
    chunkSnapshots: [latch],
  });
  assert.doesNotThrow(() => ledger.updateAttempt(id, {
    fixedUpdate: 21,
    lockTarget,
    phases: [{ phase: "release", fixedUpdate: 21, timestampMs: 350.07 }],
    chunkSnapshots: [latch],
  }));
  assert.throws(() => ledger.updateAttempt(id, {
    lockTarget: {
      selection: { anchorId: "span-return", score: [-9_000, 600, 1, "span-return"] },
      descriptorDigests: { target: "target-b", landing: "landing-b" },
    },
  }), /already recorded/);
  assert.throws(() => ledger.updateAttempt(id, {
    phase: { phase: "release", fixedUpdate: 22, timestampMs: 366.74 },
  }), /already recorded/);
  assert.throws(() => ledger.updateAttempt(id, {
    chunkSnapshot: {
      phase: "latch",
      snapshot: { ...latch.snapshot, active: ["-2:-2"] },
    },
  }), /already recorded/);

  const receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.selection.anchorId, "span-far");
  assert.deepEqual(receipt.descriptorDigests, { target: "target-a", landing: "landing-a" });
  assert.deepEqual(receipt.phases.release, { fixedUpdate: 21, timestampMs: 350.07 });
  assert.deepEqual(receipt.chunks.latch.active, ["-2:-2", "-3:-2"]);
});

test("debug interruption closes the active attempt without inventing a failure", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  ledger.finalizeAttempt(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    finalPosition: { x: -20, y: 6, z: -15 },
    failureReason: "none",
    interruptionReason: "debug-teleport",
  });
  let receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.status, "settling");
  assert.equal(receipt.outcome.failureReason, "none");
  assert.equal(receipt.outcome.completionKind, "failure");
  assert.equal(receipt.outcome.interruptionReason, "debug-teleport");
  assert.equal(ledger.getLedger().activeAttemptId, null);
  settle(ledger, 366.74);
  receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.settledFrames, 30);
});

test("combat interrupt is an additive closed completion that cannot invent failure truth", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  ledger.finalizeAttempt(id, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    finalPosition: { x: -31.5, y: 8, z: -26.5 },
    failureReason: "none",
    completionKind: "combat-interrupt",
  });
  assert.equal(ledger.getLedger().receipts[0].outcome.completionKind, "combat-interrupt");

  const invalid = new GrappleReceiptLedger();
  primeHistory(invalid);
  const invalidId = begin(invalid, 20, 333.4);
  assert.throws(() => invalid.finalizeAttempt(invalidId, {
    fixedUpdate: 21,
    timestampMs: 350.07,
    finalPosition: { x: -31.5, y: 8, z: -26.5 },
    failureReason: "target-unavailable",
    completionKind: "combat-interrupt",
  }), /cannot carry a grapple failure/);
});

test("combat socket locks retain discriminated target truth without inventing a landing", () => {
  const ledger = new GrappleReceiptLedger();
  primeHistory(ledger);
  const id = begin(ledger, 20, 333.4);
  ledger.updateAttempt(id, {
    fixedUpdate: 21,
    lockTarget: {
      selection: {
        anchorId: "cinder-court:watcher:ward",
        score: [-9_900, 144, -1, "cinder-court:watcher:ward"],
        targetKind: "fixed-combat-socket",
      },
      descriptorDigests: {
        target: "combat-socket-v1:ward",
        landing: null,
      },
    },
  });
  const receipt = ledger.getLedger().receipts[0];
  assert.equal(receipt.selection.targetKind, "fixed-combat-socket");
  assert.deepEqual(receipt.descriptorDigests, {
    target: "combat-socket-v1:ward",
    landing: null,
  });
});
