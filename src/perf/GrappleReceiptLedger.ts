import {
  GRAPPLE_FAILURE_REASONS,
  GRAPPLE_TARGET_REJECTION_REASONS,
  type GrappleAimWorld,
  type GrappleFailureReason,
  type GrappleScore,
  type GrappleTargetRejectionReason,
  type GrappleVec3,
} from "../grapple/types.ts";

/*
 * This ledger records action truth but owns no gameplay decisions. All inputs
 * are cloned into JSON-safe data before the renderer/benchmark can inspect it.
 */

export const GRAPPLE_RECEIPT_CAPACITY = 32 as const;
export const GRAPPLE_RECEIPT_PREHISTORY_MS = 250 as const;
export const GRAPPLE_RECEIPT_SETTLED_FRAMES = 30 as const;

const RENDER_HISTORY_MS = 1_000;

export type GrappleReceiptStatus = "tracking" | "settling" | "completed";
export type GrappleReceiptCompletionKind = "traversal" | "combat-interrupt" | "failure";

export type GrappleReceiptPhase =
  | "seeking"
  | "fire"
  | "latch"
  | "pull"
  | "release"
  | "landing"
  | "fall"
  | "recovery";

export interface GrappleActionEdges {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly released: boolean;
}

export interface GrappleReceiptInputSample extends GrappleActionEdges {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly inputSource: string;
}

export interface GrappleConsideredAnchor {
  readonly id: string;
  readonly rejectionReasons: readonly GrappleTargetRejectionReason[];
}

export interface GrappleReceiptSelection {
  readonly anchorId: string;
  readonly score: GrappleScore;
  /** Omitted for byte-compatible Slice 2A receipts. */
  readonly targetKind?: "fixed-combat-socket";
}

export interface GrappleReceiptPhaseStamp {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
}

export interface GrappleReceiptPhaseUpdate extends GrappleReceiptPhaseStamp {
  readonly phase: GrappleReceiptPhase;
}

export interface GrappleReceiptChunkSnapshot {
  readonly active: readonly string[];
  readonly desired: readonly string[];
  readonly resident: readonly string[];
}

export interface GrappleReceiptFrameSample {
  readonly renderedFrame: number;
  readonly timestampMs: number;
  readonly intervalMs: number | null;
  readonly phase: "pre-press" | "post-press";
  readonly actionSettled: boolean | null;
}

export interface GrappleReceiptPrehistory {
  readonly status: "complete" | "startup-shortfall";
  readonly reason: string;
  readonly requestedMs: 250;
  readonly pressedAtMs: number;
  readonly windowStartedAtMs: number | null;
  readonly coveredMs: number;
  readonly frameCount: number;
}

export interface GrappleReceiptFrameWindow {
  status: GrappleReceiptStatus;
  reason: string;
  readonly pressedAtMs: number;
  completedAtMs: number | null;
  prePressDurationMs: number;
  postPressDurationMs: number;
  totalWindowDurationMs: number;
  frameSampleCount: number;
  intervalSampleCount: number;
  samples: GrappleReceiptFrameSample[];
  intervalMs: {
    mean: number;
    p50: number;
    p95: number;
    p99: number;
    max: number;
  };
  framesOver16_7Ms: number;
  framesOver25Ms: number;
  framesOver33Ms: number;
  framesOver50Ms: number;
}

export interface GrappleAttemptReceipt {
  readonly id: string;
  status: GrappleReceiptStatus;
  readonly classification: "production-grapple-attempt";
  readonly inputSource: string;
  readonly fixedUpdates: {
    readonly started: number;
    lastUpdated: number;
    finalized: number | null;
  };
  readonly inputSamples: GrappleReceiptInputSample[];
  readonly player: {
    readonly start: GrappleVec3;
    final: GrappleVec3 | null;
  };
  readonly aim: GrappleAimWorld;
  consideredAnchors: GrappleConsideredAnchor[];
  selection: GrappleReceiptSelection | null;
  readonly phases: Record<GrappleReceiptPhase, GrappleReceiptPhaseStamp | null>;
  readonly descriptorDigests: {
    target: string | null;
    landing: string | null;
  };
  readonly sweepSamples: {
    cable: number;
    player: number;
  };
  readonly chunks: {
    latch: GrappleReceiptChunkSnapshot | null;
    landing: GrappleReceiptChunkSnapshot | null;
  };
  readonly anchorIntegrity: {
    inspectedRecordCount: number;
    duplicateCount: number;
    sourceOwnershipMismatchCount: number;
    definitionMismatchCount: number;
    digestMismatchCount: number;
    residencyMismatchCount: number;
    /** Compatibility umbrella: sum of the four mismatch categories above. */
    transformMismatchCount: number;
  };
  readonly outcome: {
    completionKind: GrappleReceiptCompletionKind | null;
    failureReason: GrappleFailureReason | null;
    interruptionReason: string | null;
    finalizedAtMs: number | null;
  };
  readonly prehistory: GrappleReceiptPrehistory;
  readonly frameWindow: GrappleReceiptFrameWindow;
  settledFrames: number;
  readonly requiredSettledFrames: 30;
  completedAtRenderedFrame: number | null;
}

export interface GrappleReceiptLedgerSnapshot {
  readonly status: "runtime-owned";
  readonly detail: string;
  readonly capacity: 32;
  readonly requestedPrehistoryMs: 250;
  readonly requiredSettledFrames: 30;
  readonly renderedFrames: number;
  readonly receiptCount: number;
  readonly trackingCount: number;
  readonly settlingCount: number;
  readonly completedCount: number;
  readonly activeAttemptId: string | null;
  readonly benchmarkAttemptId: string | null;
  readonly receipts: GrappleAttemptReceipt[];
}

export interface BeginGrappleAttemptInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly inputSource: string;
  readonly edges: GrappleActionEdges;
  readonly startPosition: GrappleVec3;
  readonly aim: GrappleAimWorld;
}

export interface UpdateGrappleAttemptInput {
  readonly fixedUpdate?: number;
  readonly timestampMs?: number;
  readonly inputSource?: string;
  readonly edges?: GrappleActionEdges;
  readonly consideredAnchors?: readonly GrappleConsideredAnchor[];
  /** Locked selection and descriptor truth are one atomic, set-once fact. */
  readonly lockTarget?: Readonly<{
    selection: GrappleReceiptSelection;
    descriptorDigests: Readonly<{
      target: string;
      landing: string | null;
    }>;
  }>;
  readonly phase?: GrappleReceiptPhaseUpdate;
  readonly phases?: readonly GrappleReceiptPhaseUpdate[];
  readonly sweepSamples?: Readonly<{
    cable?: number;
    player?: number;
  }>;
  readonly chunkSnapshot?: Readonly<{
    phase: "latch" | "landing";
    snapshot: GrappleReceiptChunkSnapshot;
  }>;
  readonly chunkSnapshots?: readonly Readonly<{
    phase: "latch" | "landing";
    snapshot: GrappleReceiptChunkSnapshot;
  }>[];
  readonly anchorIntegrity?: Readonly<{
    inspectedRecordCount?: number;
    duplicateCount?: number;
    sourceOwnershipMismatchCount?: number;
    definitionMismatchCount?: number;
    digestMismatchCount?: number;
    residencyMismatchCount?: number;
    transformMismatchCount?: number;
  }>;
}

export interface FinalizeGrappleAttemptInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly finalPosition: GrappleVec3;
  readonly failureReason: GrappleFailureReason;
  /** Existing callers derive traversal/failure; combat completion is explicit. */
  readonly completionKind?: GrappleReceiptCompletionKind;
  readonly interruptionReason?: string | null;
}

interface RenderFrameRecord {
  readonly renderedFrame: number;
  readonly timestampMs: number;
  readonly intervalMs: number | null;
}

export class GrappleReceiptLedger {
  private readonly receipts: GrappleAttemptReceipt[] = [];
  private readonly renderHistory: RenderFrameRecord[] = [];
  private attemptSequence = 0;
  private renderedFrames = 0;
  private lastRenderedAtMs: number | null = null;
  private activeAttemptId: string | null = null;
  private benchmarkAttemptId: string | null = null;

  /** Called once immediately after a real render submission. */
  noteRenderedFrame(timestampMs: number, actionSettled: boolean): void {
    const timestamp = finite("Rendered-frame timestamp", timestampMs);
    if (this.lastRenderedAtMs !== null && timestamp < this.lastRenderedAtMs) {
      throw new RangeError("Rendered-frame timestamps must be monotonic");
    }
    this.renderedFrames += 1;
    const frame: RenderFrameRecord = Object.freeze({
      renderedFrame: this.renderedFrames,
      timestampMs: timestamp,
      intervalMs: this.lastRenderedAtMs === null ? null : timestamp - this.lastRenderedAtMs,
    });

    for (const receipt of this.receipts) {
      if (receipt.status === "completed") continue;
      receipt.frameWindow.samples.push(toFrameSample(frame, "post-press", actionSettled));
      if (receipt.status === "settling") {
        receipt.settledFrames = actionSettled ? receipt.settledFrames + 1 : 0;
        if (receipt.settledFrames >= GRAPPLE_RECEIPT_SETTLED_FRAMES) {
          receipt.status = "completed";
          receipt.completedAtRenderedFrame = this.renderedFrames;
          receipt.frameWindow.completedAtMs = timestamp;
        }
      }
      refreshFrameWindow(receipt);
    }

    this.renderHistory.push(frame);
    const oldestAllowed = timestamp - RENDER_HISTORY_MS;
    while (
      this.renderHistory.length > 0
      && (this.renderHistory[0]?.timestampMs ?? timestamp) < oldestAllowed
    ) {
      this.renderHistory.shift();
    }
    this.lastRenderedAtMs = timestamp;
  }

  beginAttempt(input: BeginGrappleAttemptInput): string {
    if (this.activeAttemptId !== null) {
      throw new Error(`Cannot begin a grapple attempt while ${this.activeAttemptId} is still active`);
    }
    this.ensureCapacityForNewAttempt();
    const fixedUpdate = nonNegativeInteger("Attempt fixedUpdate", input.fixedUpdate);
    const timestampMs = finite("Attempt timestampMs", input.timestampMs);
    const inputSource = nonEmpty("Attempt inputSource", input.inputSource);
    const prehistoryFrames = this.selectPrehistoryFrames(timestampMs);
    const prehistory = summarizePrehistory(timestampMs, prehistoryFrames);

    this.attemptSequence += 1;
    const id = `grapple-attempt-${this.attemptSequence}`;
    const receipt: GrappleAttemptReceipt = {
      id,
      status: "tracking",
      classification: "production-grapple-attempt",
      inputSource,
      fixedUpdates: {
        started: fixedUpdate,
        lastUpdated: fixedUpdate,
        finalized: null,
      },
      inputSamples: [cloneInputSample({
        ...input.edges,
        fixedUpdate,
        timestampMs,
        inputSource,
      })],
      player: {
        start: cloneVec3("Attempt startPosition", input.startPosition),
        final: null,
      },
      aim: cloneAim(input.aim),
      consideredAnchors: [],
      selection: null,
      phases: createPhaseRecord({ fixedUpdate, timestampMs }),
      descriptorDigests: { target: null, landing: null },
      sweepSamples: { cable: 0, player: 0 },
      chunks: { latch: null, landing: null },
      anchorIntegrity: {
        inspectedRecordCount: 0,
        duplicateCount: 0,
        sourceOwnershipMismatchCount: 0,
        definitionMismatchCount: 0,
        digestMismatchCount: 0,
        residencyMismatchCount: 0,
        transformMismatchCount: 0,
      },
      outcome: {
        completionKind: null,
        failureReason: null,
        interruptionReason: null,
        finalizedAtMs: null,
      },
      prehistory,
      frameWindow: createFrameWindow(timestampMs, prehistoryFrames),
      settledFrames: 0,
      requiredSettledFrames: GRAPPLE_RECEIPT_SETTLED_FRAMES,
      completedAtRenderedFrame: null,
    };
    this.receipts.push(receipt);
    this.activeAttemptId = id;
    return id;
  }

  updateAttempt(attemptId: string, update: UpdateGrappleAttemptInput): void {
    const receipt = this.requireActiveReceipt(attemptId);
    const updateFixed = update.fixedUpdate === undefined
      ? receipt.fixedUpdates.lastUpdated
      : assertFixedUpdateProgress(receipt, update.fixedUpdate);
    if (update.fixedUpdate !== undefined) receipt.fixedUpdates.lastUpdated = updateFixed;

    if (update.edges) {
      if (update.timestampMs === undefined) throw new TypeError("Input edges require timestampMs");
      const timestampMs = finite("Input edge timestampMs", update.timestampMs);
      receipt.inputSamples.push(cloneInputSample({
        ...update.edges,
        fixedUpdate: updateFixed,
        timestampMs,
        inputSource: nonEmpty("Input edge inputSource", update.inputSource ?? receipt.inputSource),
      }));
    }
    if (update.consideredAnchors) {
      receipt.consideredAnchors = cloneConsideredAnchors(update.consideredAnchors);
    }
    if (update.lockTarget) lockReceiptTarget(receipt, attemptId, update.lockTarget);
    const phaseUpdates = [
      ...(update.phase ? [update.phase] : []),
      ...(update.phases ?? []),
    ];
    for (const phase of phaseUpdates) recordReceiptPhase(receipt, attemptId, phase);
    if (update.sweepSamples) {
      if (update.sweepSamples.cable !== undefined) {
        receipt.sweepSamples.cable = nonNegativeInteger(
          "Cable sweep sample count",
          update.sweepSamples.cable,
        );
      }
      if (update.sweepSamples.player !== undefined) {
        receipt.sweepSamples.player = nonNegativeInteger(
          "Player sweep sample count",
          update.sweepSamples.player,
        );
      }
    }
    const chunkSnapshots = [
      ...(update.chunkSnapshot ? [update.chunkSnapshot] : []),
      ...(update.chunkSnapshots ?? []),
    ];
    for (const chunkSnapshot of chunkSnapshots) {
      recordChunkSnapshot(receipt, attemptId, chunkSnapshot.phase, chunkSnapshot.snapshot);
    }
    if (update.anchorIntegrity) {
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "inspectedRecordCount", "Anchor inspected record count");
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "duplicateCount", "Anchor duplicate count");
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "sourceOwnershipMismatchCount", "Anchor source ownership mismatch count");
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "definitionMismatchCount", "Anchor definition mismatch count");
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "digestMismatchCount", "Anchor digest mismatch count");
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "residencyMismatchCount", "Anchor residency mismatch count");
      retainMaximumIntegrityCount(receipt, update.anchorIntegrity, "transformMismatchCount", "Anchor transform mismatch count");
      receipt.anchorIntegrity.transformMismatchCount = Math.max(
        receipt.anchorIntegrity.transformMismatchCount,
        receipt.anchorIntegrity.sourceOwnershipMismatchCount
          + receipt.anchorIntegrity.definitionMismatchCount
          + receipt.anchorIntegrity.digestMismatchCount
          + receipt.anchorIntegrity.residencyMismatchCount,
      );
    }
  }

  finalizeAttempt(attemptId: string, input: FinalizeGrappleAttemptInput): void {
    const receipt = this.requireActiveReceipt(attemptId);
    const fixedUpdate = assertFixedUpdateProgress(receipt, input.fixedUpdate);
    const timestampMs = finite("Attempt final timestampMs", input.timestampMs);
    if (timestampMs < receipt.prehistory.pressedAtMs) {
      throw new RangeError("Attempt final timestamp cannot precede its press timestamp");
    }
    receipt.fixedUpdates.lastUpdated = fixedUpdate;
    receipt.fixedUpdates.finalized = fixedUpdate;
    receipt.player.final = cloneVec3("Attempt finalPosition", input.finalPosition);
    const failureReason = closedFailureReason(input.failureReason);
    const interruptionReason = nullableString(
      "Attempt interruptionReason",
      input.interruptionReason ?? null,
    );
    const completionKind = input.completionKind === undefined
      ? interruptionReason !== null
        ? "failure"
        : failureReason === "none" ? "traversal" : "failure"
      : closedCompletionKind(input.completionKind);
    if (completionKind === "combat-interrupt" && failureReason !== "none") {
      throw new RangeError("A combat-interrupt completion cannot carry a grapple failure");
    }
    if (completionKind === "traversal" && failureReason !== "none") {
      throw new RangeError("A traversal completion cannot carry a grapple failure");
    }
    if (completionKind === "failure" && failureReason === "none" && interruptionReason === null) {
      throw new RangeError("A failure completion requires a closed grapple failure reason");
    }
    receipt.outcome.completionKind = completionKind;
    receipt.outcome.failureReason = failureReason;
    receipt.outcome.interruptionReason = interruptionReason;
    receipt.outcome.finalizedAtMs = timestampMs;
    receipt.status = "settling";
    receipt.frameWindow.status = "settling";
    receipt.frameWindow.reason = "Action outcome is closed; awaiting 30 contiguous settled rendered frames.";
    this.activeAttemptId = null;
  }

  /** Pins one receipt against capacity pruning while an external benchmark reads it. */
  setBenchmarkAttempt(attemptId: string | null): void {
    if (attemptId !== null && !this.receipts.some((receipt) => receipt.id === attemptId)) {
      throw new Error(`Unknown grapple attempt: ${attemptId}`);
    }
    this.benchmarkAttemptId = attemptId;
  }

  getLedger(): GrappleReceiptLedgerSnapshot {
    const snapshot: GrappleReceiptLedgerSnapshot = {
      status: "runtime-owned",
      detail: "Attempts open on the production grapple press, retain a literal 250 ms rendered-frame prehistory, and complete after 30 contiguous settled rendered frames.",
      capacity: GRAPPLE_RECEIPT_CAPACITY,
      requestedPrehistoryMs: GRAPPLE_RECEIPT_PREHISTORY_MS,
      requiredSettledFrames: GRAPPLE_RECEIPT_SETTLED_FRAMES,
      renderedFrames: this.renderedFrames,
      receiptCount: this.receipts.length,
      trackingCount: this.receipts.filter((receipt) => receipt.status === "tracking").length,
      settlingCount: this.receipts.filter((receipt) => receipt.status === "settling").length,
      completedCount: this.receipts.filter((receipt) => receipt.status === "completed").length,
      activeAttemptId: this.activeAttemptId,
      benchmarkAttemptId: this.benchmarkAttemptId,
      receipts: this.receipts,
    };
    return JSON.parse(JSON.stringify(snapshot)) as GrappleReceiptLedgerSnapshot;
  }

  private requireActiveReceipt(attemptId: string): GrappleAttemptReceipt {
    const receipt = this.receipts.find((candidate) => candidate.id === attemptId);
    if (!receipt) throw new Error(`Unknown grapple attempt: ${attemptId}`);
    if (receipt.status !== "tracking" || this.activeAttemptId !== attemptId) {
      throw new Error(`Grapple attempt ${attemptId} is not active`);
    }
    return receipt;
  }

  private ensureCapacityForNewAttempt(): void {
    while (this.receipts.length >= GRAPPLE_RECEIPT_CAPACITY) {
      const removableIndex = this.receipts.findIndex((receipt) => (
        receipt.status === "completed" && receipt.id !== this.benchmarkAttemptId
      ));
      if (removableIndex < 0) {
        throw new Error("Grapple receipt capacity is full of active, settling, or benchmark-protected evidence");
      }
      this.receipts.splice(removableIndex, 1);
    }
  }

  private selectPrehistoryFrames(pressedAtMs: number): readonly RenderFrameRecord[] {
    const threshold = pressedAtMs - GRAPPLE_RECEIPT_PREHISTORY_MS;
    let anchorIndex = -1;
    for (let index = this.renderHistory.length - 1; index >= 0; index -= 1) {
      const frame = this.renderHistory[index];
      if (frame && frame.timestampMs <= threshold) {
        anchorIndex = index;
        break;
      }
    }
    const startIndex = anchorIndex >= 0 ? anchorIndex : 0;
    return this.renderHistory
      .slice(startIndex)
      .filter((frame) => frame.timestampMs <= pressedAtMs);
  }
}

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite, received ${value}`);
  return Object.is(value, -0) ? 0 : value;
}

function nonNegativeInteger(label: string, value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer, received ${value}`);
  }
  return value;
}

function nonEmpty(label: string, value: string): string {
  if (value.trim().length === 0) throw new TypeError(`${label} must not be empty`);
  return value;
}

function nullableString(label: string, value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return nonEmpty(label, value);
}

function cloneVec3(label: string, value: GrappleVec3): GrappleVec3 {
  return Object.freeze({
    x: finite(`${label}.x`, value.x),
    y: finite(`${label}.y`, value.y),
    z: finite(`${label}.z`, value.z),
  });
}

function cloneAim(value: GrappleAimWorld): GrappleAimWorld {
  return Object.freeze({
    x: finite("Attempt aim.x", value.x),
    z: finite("Attempt aim.z", value.z),
  });
}

function cloneInputSample(value: GrappleReceiptInputSample): GrappleReceiptInputSample {
  return Object.freeze({
    fixedUpdate: nonNegativeInteger("Input fixedUpdate", value.fixedUpdate),
    timestampMs: finite("Input timestampMs", value.timestampMs),
    inputSource: nonEmpty("Input source", value.inputSource),
    held: booleanValue("Input held", value.held),
    pressed: booleanValue("Input pressed", value.pressed),
    released: booleanValue("Input released", value.released),
  });
}

function cloneConsideredAnchors(
  anchors: readonly GrappleConsideredAnchor[],
): GrappleConsideredAnchor[] {
  return [...anchors]
    .sort((a, b) => compareStrings(a.id, b.id))
    .map((anchor) => Object.freeze({
      id: nonEmpty("Considered anchor id", anchor.id),
      rejectionReasons: Object.freeze(anchor.rejectionReasons.map(closedRejectionReason)),
    }));
}

function cloneSelection(selection: GrappleReceiptSelection): GrappleReceiptSelection {
  const score: GrappleScore = Object.freeze([
    finite("Selected score aim", selection.score[0]),
    finite("Selected score distance", selection.score[1]),
    finite("Selected score priority", selection.score[2]),
    nonEmpty("Selected score id", selection.score[3]),
  ]);
  const anchorId = nonEmpty("Selected anchor id", selection.anchorId);
  if (score[3] !== anchorId) {
    throw new TypeError(`Selected score anchor id ${score[3]} does not match ${anchorId}`);
  }
  return Object.freeze({
    anchorId,
    score,
    ...(selection.targetKind === "fixed-combat-socket"
      ? { targetKind: "fixed-combat-socket" as const }
      : {}),
  });
}

function lockReceiptTarget(
  receipt: GrappleAttemptReceipt,
  attemptId: string,
  lock: NonNullable<UpdateGrappleAttemptInput["lockTarget"]>,
): void {
  const selection = cloneSelection(lock.selection);
  const target = nonEmpty("Target descriptor digest", lock.descriptorDigests.target);
  const landing = lock.selection.targetKind === "fixed-combat-socket"
    ? lock.descriptorDigests.landing === null
      ? null
      : (() => { throw new TypeError("A combat socket has no landing descriptor digest"); })()
    : nonEmpty("Landing descriptor digest", lock.descriptorDigests.landing ?? "");
  if (receipt.selection === null) {
    if (receipt.descriptorDigests.target !== null || receipt.descriptorDigests.landing !== null) {
      throw new Error(`Grapple attempt ${attemptId} has partial locked-target truth`);
    }
    receipt.selection = selection;
    receipt.descriptorDigests.target = target;
    receipt.descriptorDigests.landing = landing;
    return;
  }

  const previous = receipt.selection;
  const identical = previous.anchorId === selection.anchorId
    && previous.targetKind === selection.targetKind
    && previous.score.every((value, index) => value === selection.score[index])
    && receipt.descriptorDigests.target === target
    && receipt.descriptorDigests.landing === landing;
  if (!identical) {
    throw new Error(`Locked target truth is already recorded for ${attemptId}`);
  }
}

function recordReceiptPhase(
  receipt: GrappleAttemptReceipt,
  attemptId: string,
  phase: GrappleReceiptPhaseUpdate,
): void {
  const stamp = Object.freeze({
    fixedUpdate: assertFixedUpdateProgress(receipt, phase.fixedUpdate),
    timestampMs: finite("Phase timestampMs", phase.timestampMs),
  });
  receipt.fixedUpdates.lastUpdated = Math.max(receipt.fixedUpdates.lastUpdated, stamp.fixedUpdate);
  const previous = receipt.phases[phase.phase];
  if (previous && (
    previous.fixedUpdate !== stamp.fixedUpdate
    || previous.timestampMs !== stamp.timestampMs
  )) {
    throw new Error(`Phase ${phase.phase} is already recorded for ${attemptId}`);
  }
  if (!previous) receipt.phases[phase.phase] = stamp;
}

function recordChunkSnapshot(
  receipt: GrappleAttemptReceipt,
  attemptId: string,
  phase: "latch" | "landing",
  source: GrappleReceiptChunkSnapshot,
): void {
  const snapshot = cloneChunkSnapshot(source);
  const previous = receipt.chunks[phase];
  if (previous && !chunkSnapshotsEqual(previous, snapshot)) {
    throw new Error(`Chunk snapshot ${phase} is already recorded for ${attemptId}`);
  }
  if (!previous) receipt.chunks[phase] = snapshot;
}

function chunkSnapshotsEqual(
  left: GrappleReceiptChunkSnapshot,
  right: GrappleReceiptChunkSnapshot,
): boolean {
  const same = (a: readonly string[], b: readonly string[]): boolean => (
    a.length === b.length && a.every((value, index) => value === b[index])
  );
  return same(left.active, right.active)
    && same(left.desired, right.desired)
    && same(left.resident, right.resident);
}

function retainMaximumIntegrityCount(
  receipt: GrappleAttemptReceipt,
  update: NonNullable<UpdateGrappleAttemptInput["anchorIntegrity"]>,
  key: keyof GrappleAttemptReceipt["anchorIntegrity"],
  label: string,
): void {
  const value = update[key];
  if (value === undefined) return;
  receipt.anchorIntegrity[key] = Math.max(
    receipt.anchorIntegrity[key],
    nonNegativeInteger(label, value),
  );
}

function booleanValue(label: string, value: boolean): boolean {
  if (typeof value !== "boolean") throw new TypeError(`${label} must be a boolean`);
  return value;
}

function closedFailureReason(value: GrappleFailureReason): GrappleFailureReason {
  if (!GRAPPLE_FAILURE_REASONS.includes(value)) {
    throw new TypeError(`Unknown grapple failure reason: ${value}`);
  }
  return value;
}

function closedCompletionKind(value: GrappleReceiptCompletionKind): GrappleReceiptCompletionKind {
  if (value !== "traversal" && value !== "combat-interrupt" && value !== "failure") {
    throw new TypeError(`Unknown grapple completion kind: ${String(value)}`);
  }
  return value;
}

function closedRejectionReason(value: GrappleTargetRejectionReason): GrappleTargetRejectionReason {
  if (!GRAPPLE_TARGET_REJECTION_REASONS.includes(value)) {
    throw new TypeError(`Unknown grapple target rejection reason: ${value}`);
  }
  return value;
}

function cloneChunkSnapshot(snapshot: GrappleReceiptChunkSnapshot): GrappleReceiptChunkSnapshot {
  const sortedUnique = (label: string, keys: readonly string[]): readonly string[] => {
    const normalized = keys.map((key) => nonEmpty(label, key));
    return Object.freeze([...new Set(normalized)].sort(compareStrings));
  };
  return Object.freeze({
    active: sortedUnique("Active chunk key", snapshot.active),
    desired: sortedUnique("Desired chunk key", snapshot.desired),
    resident: sortedUnique("Resident chunk key", snapshot.resident),
  });
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function assertFixedUpdateProgress(receipt: GrappleAttemptReceipt, value: number): number {
  const fixedUpdate = nonNegativeInteger("Attempt fixedUpdate", value);
  if (fixedUpdate < receipt.fixedUpdates.lastUpdated) {
    throw new RangeError(`Attempt fixedUpdate regressed from ${receipt.fixedUpdates.lastUpdated} to ${fixedUpdate}`);
  }
  return fixedUpdate;
}

function createPhaseRecord(seeking: GrappleReceiptPhaseStamp): Record<
  GrappleReceiptPhase,
  GrappleReceiptPhaseStamp | null
> {
  return {
    seeking: Object.freeze({ ...seeking }),
    fire: null,
    latch: null,
    pull: null,
    release: null,
    landing: null,
    fall: null,
    recovery: null,
  };
}

function summarizePrehistory(
  pressedAtMs: number,
  frames: readonly RenderFrameRecord[],
): GrappleReceiptPrehistory {
  const first = frames[0];
  const coveredMs = first ? Math.max(0, pressedAtMs - first.timestampMs) : 0;
  const complete = coveredMs >= GRAPPLE_RECEIPT_PREHISTORY_MS;
  return Object.freeze({
    status: complete ? "complete" : "startup-shortfall",
    reason: complete
      ? "A retained rendered frame at or before press minus 250 ms anchors the literal prehistory."
      : "Fewer than 250 ms of rendered-frame history existed before press; samples are not extrapolated.",
    requestedMs: GRAPPLE_RECEIPT_PREHISTORY_MS,
    pressedAtMs,
    windowStartedAtMs: first?.timestampMs ?? null,
    coveredMs,
    frameCount: frames.length,
  });
}

function createFrameWindow(
  pressedAtMs: number,
  prehistory: readonly RenderFrameRecord[],
): GrappleReceiptFrameWindow {
  return {
    status: "tracking",
    reason: "Collecting real rendered-frame intervals from press through the settled tail.",
    pressedAtMs,
    completedAtMs: null,
    prePressDurationMs: prehistory[0] ? pressedAtMs - prehistory[0].timestampMs : 0,
    postPressDurationMs: 0,
    totalWindowDurationMs: 0,
    frameSampleCount: prehistory.length,
    intervalSampleCount: 0,
    samples: prehistory.map((frame, index) => ({
      ...toFrameSample(frame, "pre-press", null),
      intervalMs: index === 0 ? null : frame.intervalMs,
    })),
    intervalMs: { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 },
    framesOver16_7Ms: 0,
    framesOver25Ms: 0,
    framesOver33Ms: 0,
    framesOver50Ms: 0,
  };
}

function toFrameSample(
  frame: RenderFrameRecord,
  phase: GrappleReceiptFrameSample["phase"],
  actionSettled: boolean | null,
): GrappleReceiptFrameSample {
  return Object.freeze({ ...frame, phase, actionSettled });
}

function refreshFrameWindow(receipt: GrappleAttemptReceipt): void {
  const evidence = receipt.frameWindow;
  const first = evidence.samples[0];
  const last = evidence.samples.at(-1);
  const intervals = evidence.samples.flatMap((sample) => (
    sample.intervalMs === null ? [] : [sample.intervalMs]
  ));
  evidence.status = receipt.status;
  evidence.reason = receipt.status === "completed"
    ? "Finalized on the 30th contiguous rendered frame after the action settled."
    : receipt.status === "settling"
      ? "Action outcome is closed; awaiting 30 contiguous settled rendered frames."
      : "Collecting real rendered-frame intervals from press through the settled tail.";
  evidence.prePressDurationMs = first ? Math.max(0, evidence.pressedAtMs - first.timestampMs) : 0;
  evidence.postPressDurationMs = last ? Math.max(0, last.timestampMs - evidence.pressedAtMs) : 0;
  evidence.totalWindowDurationMs = first && last ? Math.max(0, last.timestampMs - first.timestampMs) : 0;
  evidence.frameSampleCount = evidence.samples.length;
  evidence.intervalSampleCount = intervals.length;
  evidence.intervalMs = summarizeNumbers(intervals);
  evidence.framesOver16_7Ms = intervals.filter((interval) => interval > 16.7).length;
  evidence.framesOver25Ms = intervals.filter((interval) => interval > 25).length;
  evidence.framesOver33Ms = intervals.filter((interval) => interval > 33).length;
  evidence.framesOver50Ms = intervals.filter((interval) => interval > 50).length;
}

function summarizeNumbers(
  values: readonly number[],
): GrappleReceiptFrameWindow["intervalMs"] {
  if (values.length === 0) return { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  const sorted = [...values].sort((left, right) => left - right);
  const percentile = (fraction: number): number => (
    sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))] ?? 0
  );
  return {
    mean: sorted.reduce((total, value) => total + value, 0) / sorted.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: sorted.at(-1) ?? 0,
  };
}
