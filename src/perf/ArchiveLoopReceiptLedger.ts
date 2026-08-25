/*
 * Page-session-only evidence for the bounded Archive return / First Night arc.
 * The ledger observes committed truth and never advances gameplay, chooses an
 * interaction, writes persistence, or imports a renderer value.
 */

export const ARCHIVE_LOOP_RECEIPT_PREHISTORY_MS = 250 as const;
export const ARCHIVE_LOOP_RECEIPT_SETTLED_FRAMES = 30 as const;
export const ARCHIVE_LOOP_RENDER_HISTORY_CAPACITY = 256 as const;
export const ARCHIVE_LOOP_INPUT_CAPACITY = 128 as const;
export const ARCHIVE_LOOP_ACTION_CAPACITY = 128 as const;
export const ARCHIVE_LOOP_TRANSITION_CAPACITY = 64 as const;
export const ARCHIVE_LOOP_TIMING_CAPACITY = 256 as const;
export const ARCHIVE_LOOP_RESOURCE_CAPACITY = 64 as const;
export const ARCHIVE_LOOP_ISSUE_CAPACITY = 64 as const;
export const ARCHIVE_LOOP_LONG_TASK_CAPACITY = 64 as const;
export const ARCHIVE_LOOP_FACT_CAPACITY = 8 as const;

const RENDER_HISTORY_MS = 1_000;

/**
 * A requestAnimationFrame timestamp describes the frame callback boundary and
 * can precede fixed-update evidence captured with performance.now() inside that
 * callback. Archive render evidence is sampled after submission, so the later
 * of those same-origin clocks is the honest monotonic rendered-frame time.
 */
export function resolveArchiveReceiptRenderedAtMs(
  rafTimestampMs: number,
  postSubmitTimestampMs: number,
): number {
  return Math.max(
    finite("Animation frame timestamp", rafTimestampMs),
    finite("Post-submit timestamp", postSubmitTimestampMs),
  );
}

export const ARCHIVE_LOOP_BOUNDARY_STAGES = Object.freeze([
  "reveal",
  "collect",
  "return",
  "place",
  "night",
  "first-dawn",
] as const);

export const ARCHIVE_LOOP_TIMING_NAMES = Object.freeze([
  "interactionQuery",
  "archiveLoopUpdate",
  "encounterUpdate",
  "renderSubmit",
  "collision",
  "workerBuild",
  "mainThreadCommit",
] as const);

export type ArchiveLoopReceiptStatus = "idle" | "tracking" | "settling" | "completed";
export type ArchiveLoopBoundaryStage = (typeof ARCHIVE_LOOP_BOUNDARY_STAGES)[number];
export type ArchiveLoopTimingName = (typeof ARCHIVE_LOOP_TIMING_NAMES)[number];
export type ArchiveLoopInputSource = "keyboard" | "gamepad";
export type ArchiveLoopResourceState = "locked" | "available" | "carried" | "spent";

export interface ArchiveLoopFactEvidence {
  readonly id: string;
  readonly digest: string;
  readonly owner: Readonly<{ x: number; z: number }>;
  readonly residentRevision: number;
  readonly valid: boolean;
  readonly validationIssues: readonly string[];
}

export interface ArchiveLoopConservationInput {
  readonly resourceState: ArchiveLoopResourceState;
  readonly availableCount: number;
  readonly carriedCount: number;
  readonly spentCount: number;
}

export interface ArchiveLoopConservationEvidence extends ArchiveLoopConservationInput {
  readonly totalCount: number;
  readonly valid: boolean;
  readonly fixedUpdate: number;
  readonly timestampMs: number;
}

export interface ArchiveLoopButtonEdges {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly released: boolean;
}

export interface ArchiveLoopInputEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly source: ArchiveLoopInputSource;
  readonly edges: ArchiveLoopButtonEdges;
  readonly targetId: string | null;
  readonly result: "accepted" | "rejected" | "observed";
  readonly reason: string | null;
}

export interface ArchiveLoopActionEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly kind: string;
  readonly sourceId: string | null;
  readonly targetId: string | null;
  readonly result: string;
}

export type ArchiveLoopTransitionKind =
  | "resource"
  | "placement"
  | "cycle"
  | "pulse"
  | "night-outcome"
  | "state-digest"
  | "persistence";

export interface ArchiveLoopTransitionEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly kind: ArchiveLoopTransitionKind;
  readonly before: string;
  readonly after: string;
  readonly detail: string | null;
}

export interface ArchiveLoopChunkSnapshot {
  readonly active: readonly string[];
  readonly desired: readonly string[];
  readonly resident: readonly string[];
  readonly continuityFailures: number;
}

export interface ArchiveLoopBoundaryEvidence {
  readonly stage: ArchiveLoopBoundaryStage;
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly stateDigest: string;
  readonly chunks: ArchiveLoopChunkSnapshot;
}

export interface ArchiveLoopOwnerReloadEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly ownerId: string;
  readonly beforeUnload: string;
  readonly afterReload: string;
  readonly equal: boolean;
}

export interface ArchiveLoopCombatCrossReference {
  readonly encounter: "cinder" | "first-night";
  readonly encounterId: string;
  readonly definitionDigest: string;
  readonly receiptId: string;
  readonly outcome: "defeated";
}

export interface ArchiveLoopTimingSample {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly name: ArchiveLoopTimingName;
  readonly milliseconds: number;
}

export interface ArchiveLoopResourceSample {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly fps: number;
  readonly frameP95Ms: number;
  readonly framesOver25Ms: number;
  readonly rendererCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly sceneObjects: number;
  readonly visibleInstances: number;
  readonly liveMaterials: number;
  readonly activeChunks: number;
  readonly desiredChunks: number;
  readonly residentChunks: number;
  readonly collisionQueries: number;
  readonly collisionCorrections: number;
}

export interface ArchiveLoopIssueEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly kind: "browser" | "runtime" | "persistence";
  readonly message: string;
}

export interface ArchiveLoopLongTaskEvidence {
  readonly timestampMs: number;
  readonly durationMs: number;
  readonly source: string;
}

export interface ArchiveLoopFrameSample {
  readonly renderedFrame: number;
  readonly timestampMs: number;
  readonly intervalMs: number | null;
  readonly stable: boolean | null;
  readonly stateDigest: string | null;
}

export interface ArchiveLoopPrehistory {
  readonly status: "complete" | "startup-shortfall";
  readonly requestedMs: 250;
  readonly revealAtMs: number;
  readonly windowStartedAtMs: number | null;
  readonly coveredMs: number;
  readonly samples: readonly ArchiveLoopFrameSample[];
}

export interface ArchiveLoopDawnSettlement {
  readonly requiredFrames: 30;
  readonly frozenAtFixedUpdate: number | null;
  readonly frozenAtMs: number | null;
  readonly stateDigest: string | null;
  readonly contiguousStableFrames: number;
  readonly completedAtRenderedFrame: number | null;
  readonly completedAtMs: number | null;
  readonly frames: readonly ArchiveLoopFrameSample[];
}

export interface BoundedArchiveLoopEvidence<T> {
  readonly capacity: number;
  readonly totalCount: number;
  readonly droppedCount: number;
  readonly records: readonly T[];
}

export interface ArchiveLoopTimingSummary {
  readonly count: number;
  readonly mean: number;
  readonly max: number;
  readonly retainedP95: number;
  readonly retainedCount: number;
  readonly droppedCount: number;
}

export interface ArchiveLoopReceiptSnapshot {
  readonly classification: "production-archive-loop";
  readonly pageSessionId: string;
  readonly status: Exclude<ArchiveLoopReceiptStatus, "idle">;
  readonly startedAtFixedUpdate: number;
  readonly startedAtMs: number;
  readonly lastFixedUpdate: number;
  readonly lastTimestampMs: number;
  readonly startStateDigest: string;
  readonly finalStateDigest: string | null;
  readonly prehistory: ArchiveLoopPrehistory;
  readonly facts: readonly ArchiveLoopFactEvidence[];
  readonly conservation: ArchiveLoopConservationEvidence | null;
  readonly combatCrossReferences: readonly ArchiveLoopCombatCrossReference[];
  readonly boundaries: readonly ArchiveLoopBoundaryEvidence[];
  readonly ownerReload: ArchiveLoopOwnerReloadEvidence | null;
  readonly inputs: BoundedArchiveLoopEvidence<ArchiveLoopInputEvidence>;
  readonly actions: BoundedArchiveLoopEvidence<ArchiveLoopActionEvidence>;
  readonly transitions: BoundedArchiveLoopEvidence<ArchiveLoopTransitionEvidence>;
  readonly timings: BoundedArchiveLoopEvidence<ArchiveLoopTimingSample>;
  readonly timingSummary: Readonly<Record<ArchiveLoopTimingName, ArchiveLoopTimingSummary>>;
  readonly resources: BoundedArchiveLoopEvidence<ArchiveLoopResourceSample>;
  readonly issues: BoundedArchiveLoopEvidence<ArchiveLoopIssueEvidence>;
  readonly longTasks: BoundedArchiveLoopEvidence<ArchiveLoopLongTaskEvidence>;
  readonly dawnSettlement: ArchiveLoopDawnSettlement;
}

export interface ArchiveLoopLedgerSnapshot {
  readonly ownership: "page-session-only";
  readonly detail: string;
  readonly pageSessionId: string;
  readonly status: ArchiveLoopReceiptStatus;
  readonly renderedFrames: number;
  readonly receipt: ArchiveLoopReceiptSnapshot | null;
}

export interface BeginArchiveLoopReceiptInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly stateDigest: string;
  readonly wardEmberFact: ArchiveLoopFactEvidence;
  readonly conservation: ArchiveLoopConservationInput;
}

interface RenderFrameRecord {
  readonly renderedFrame: number;
  readonly timestampMs: number;
  readonly intervalMs: number | null;
}

interface TimingAccumulator {
  count: number;
  total: number;
  max: number;
}

interface MutableBoundedEvidence<T> {
  readonly capacity: number;
  totalCount: number;
  records: T[];
}

interface MutableArchiveLoopReceipt {
  readonly classification: "production-archive-loop";
  readonly pageSessionId: string;
  status: Exclude<ArchiveLoopReceiptStatus, "idle">;
  readonly startedAtFixedUpdate: number;
  readonly startedAtMs: number;
  lastFixedUpdate: number;
  lastTimestampMs: number;
  readonly startStateDigest: string;
  finalStateDigest: string | null;
  readonly prehistory: ArchiveLoopPrehistory;
  readonly facts: Map<string, ArchiveLoopFactEvidence>;
  conservation: ArchiveLoopConservationEvidence | null;
  readonly combatCrossReferences: Map<ArchiveLoopCombatCrossReference["encounter"], ArchiveLoopCombatCrossReference>;
  readonly boundaries: Map<ArchiveLoopBoundaryStage, ArchiveLoopBoundaryEvidence>;
  ownerReload: ArchiveLoopOwnerReloadEvidence | null;
  readonly inputs: MutableBoundedEvidence<ArchiveLoopInputEvidence>;
  readonly actions: MutableBoundedEvidence<ArchiveLoopActionEvidence>;
  readonly transitions: MutableBoundedEvidence<ArchiveLoopTransitionEvidence>;
  readonly timings: MutableBoundedEvidence<ArchiveLoopTimingSample>;
  readonly timingAccumulators: Record<ArchiveLoopTimingName, TimingAccumulator>;
  readonly resources: MutableBoundedEvidence<ArchiveLoopResourceSample>;
  readonly issues: MutableBoundedEvidence<ArchiveLoopIssueEvidence>;
  readonly longTasks: MutableBoundedEvidence<ArchiveLoopLongTaskEvidence>;
  frozenAtFixedUpdate: number | null;
  frozenAtMs: number | null;
  frozenStateDigest: string | null;
  settledFrames: ArchiveLoopFrameSample[];
  completedAtRenderedFrame: number | null;
  completedAtMs: number | null;
}

export class ArchiveLoopReceiptLedger {
  private readonly pageSessionId: string;
  private readonly renderHistory: RenderFrameRecord[] = [];
  private renderedFrames = 0;
  private lastRenderedAtMs: number | null = null;
  private receipt: MutableArchiveLoopReceipt | null = null;

  constructor(pageSessionId: string) {
    this.pageSessionId = nonEmpty("Page session ID", pageSessionId);
  }

  getStatus(): ArchiveLoopReceiptStatus {
    return this.receipt?.status ?? "idle";
  }

  hasFrozenFirstDawn(): boolean {
    return this.receipt?.frozenAtFixedUpdate !== null
      && this.receipt?.frozenAtFixedUpdate !== undefined;
  }

  /** Called once immediately after a real render submission. */
  noteRenderedFrame(input: Readonly<{
    timestampMs: number;
    stable: boolean;
    stateDigest: string;
  }>): void {
    const timestampMs = finite("Rendered frame timestamp", input.timestampMs);
    if (this.lastRenderedAtMs !== null && timestampMs < this.lastRenderedAtMs) {
      throw new RangeError("Rendered frame timestamps must be monotonic");
    }
    this.renderedFrames += 1;
    const frame: RenderFrameRecord = Object.freeze({
      renderedFrame: this.renderedFrames,
      timestampMs,
      intervalMs: this.lastRenderedAtMs === null ? null : timestampMs - this.lastRenderedAtMs,
    });
    this.lastRenderedAtMs = timestampMs;

    if (this.receipt === null) {
      this.renderHistory.push(frame);
      while (
        this.renderHistory.length > ARCHIVE_LOOP_RENDER_HISTORY_CAPACITY
        || (this.renderHistory[0] && timestampMs - this.renderHistory[0].timestampMs > RENDER_HISTORY_MS)
      ) {
        this.renderHistory.shift();
      }
      return;
    }

    if (this.receipt.status === "completed" || this.receipt.frozenAtFixedUpdate === null) return;
    const stateDigest = nonEmpty("Rendered frame state digest", input.stateDigest);
    const stable = input.stable && stateDigest === this.receipt.frozenStateDigest;
    if (!stable) {
      this.receipt.settledFrames = [];
      this.receipt.status = "settling";
      return;
    }
    this.receipt.settledFrames.push(toFrameSample(frame, true, stateDigest));
    if (this.receipt.settledFrames.length === ARCHIVE_LOOP_RECEIPT_SETTLED_FRAMES) {
      this.receipt.status = "completed";
      this.receipt.completedAtRenderedFrame = this.renderedFrames;
      this.receipt.completedAtMs = timestampMs;
      this.receipt.finalStateDigest = stateDigest;
    }
  }

  /** Opens the one page-session receipt at the durable Ward Ember reveal. */
  beginAtWardEmberReveal(input: BeginArchiveLoopReceiptInput): void {
    if (this.receipt !== null) throw new Error("Archive loop receipt already began in this page session");
    const fixedUpdate = nonNegativeInteger("Reveal fixed update", input.fixedUpdate);
    const timestampMs = finite("Reveal timestamp", input.timestampMs);
    if (this.lastRenderedAtMs !== null && timestampMs < this.lastRenderedAtMs) {
      throw new RangeError("Reveal timestamp cannot precede the latest rendered frame");
    }
    const stateDigest = nonEmpty("Reveal state digest", input.stateDigest);
    const fact = cloneFact(input.wardEmberFact);
    const prehistoryFrames = this.selectPrehistoryFrames(timestampMs);
    const prehistory = summarizePrehistory(timestampMs, prehistoryFrames);
    const timingAccumulators = Object.fromEntries(
      ARCHIVE_LOOP_TIMING_NAMES.map((name) => [name, { count: 0, total: 0, max: 0 }]),
    ) as Record<ArchiveLoopTimingName, TimingAccumulator>;
    this.receipt = {
      classification: "production-archive-loop",
      pageSessionId: this.pageSessionId,
      status: "tracking",
      startedAtFixedUpdate: fixedUpdate,
      startedAtMs: timestampMs,
      lastFixedUpdate: fixedUpdate,
      lastTimestampMs: timestampMs,
      startStateDigest: stateDigest,
      finalStateDigest: null,
      prehistory,
      facts: new Map([[fact.id, fact]]),
      conservation: null,
      combatCrossReferences: new Map(),
      boundaries: new Map(),
      ownerReload: null,
      inputs: bounded(ARCHIVE_LOOP_INPUT_CAPACITY),
      actions: bounded(ARCHIVE_LOOP_ACTION_CAPACITY),
      transitions: bounded(ARCHIVE_LOOP_TRANSITION_CAPACITY),
      timings: bounded(ARCHIVE_LOOP_TIMING_CAPACITY),
      timingAccumulators,
      resources: bounded(ARCHIVE_LOOP_RESOURCE_CAPACITY),
      issues: bounded(ARCHIVE_LOOP_ISSUE_CAPACITY),
      longTasks: bounded(ARCHIVE_LOOP_LONG_TASK_CAPACITY),
      frozenAtFixedUpdate: null,
      frozenAtMs: null,
      frozenStateDigest: null,
      settledFrames: [],
      completedAtRenderedFrame: null,
      completedAtMs: null,
    };
    this.recordConservation(fixedUpdate, timestampMs, input.conservation);
    this.renderHistory.length = 0;
  }

  recordFact(evidence: ArchiveLoopFactEvidence): void {
    const receipt = this.requireOpenReceipt();
    const fact = cloneFact(evidence);
    if (!receipt.facts.has(fact.id) && receipt.facts.size >= ARCHIVE_LOOP_FACT_CAPACITY) {
      throw new RangeError(`Archive fact capacity ${ARCHIVE_LOOP_FACT_CAPACITY} exceeded`);
    }
    receipt.facts.set(fact.id, fact);
  }

  recordConservation(
    fixedUpdate: number,
    timestampMs: number,
    input: ArchiveLoopConservationInput,
  ): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, fixedUpdate, timestampMs);
    const resourceState = oneOf("Resource state", input.resourceState, [
      "locked", "available", "carried", "spent",
    ] as const);
    const availableCount = binaryCount("Available resource count", input.availableCount);
    const carriedCount = binaryCount("Carried resource count", input.carriedCount);
    const spentCount = binaryCount("Spent resource count", input.spentCount);
    const totalCount = availableCount + carriedCount + spentCount;
    const expected = resourceState === "available"
      ? [1, 0, 0]
      : resourceState === "carried"
        ? [0, 1, 0]
        : resourceState === "spent"
          ? [0, 0, 1]
          : [0, 0, 0];
    receipt.conservation = Object.freeze({
      resourceState,
      availableCount,
      carriedCount,
      spentCount,
      totalCount,
      valid: totalCount <= 1
        && availableCount === expected[0]
        && carriedCount === expected[1]
        && spentCount === expected[2],
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
    });
  }

  recordCombatCrossReference(evidence: ArchiveLoopCombatCrossReference): void {
    const receipt = this.requireOpenReceipt();
    const record = Object.freeze({
      encounter: oneOf("Cross-reference encounter", evidence.encounter, ["cinder", "first-night"] as const),
      encounterId: nonEmpty("Cross-reference encounter ID", evidence.encounterId),
      definitionDigest: nonEmpty("Cross-reference definition digest", evidence.definitionDigest),
      receiptId: nonEmpty("Combat receipt ID", evidence.receiptId),
      outcome: oneOf("Cross-reference outcome", evidence.outcome, ["defeated"] as const),
    });
    receipt.combatCrossReferences.set(record.encounter, record);
  }

  recordInput(evidence: ArchiveLoopInputEvidence): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    pushBounded(receipt.inputs, Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      source: oneOf("Input source", evidence.source, ["keyboard", "gamepad"] as const),
      edges: Object.freeze({
        held: Boolean(evidence.edges.held),
        pressed: Boolean(evidence.edges.pressed),
        released: Boolean(evidence.edges.released),
      }),
      targetId: nullableNonEmpty("Input target ID", evidence.targetId),
      result: oneOf("Input result", evidence.result, ["accepted", "rejected", "observed"] as const),
      reason: nullableNonEmpty("Input result reason", evidence.reason),
    }));
  }

  recordAction(evidence: ArchiveLoopActionEvidence): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    pushBounded(receipt.actions, Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      kind: nonEmpty("Action kind", evidence.kind),
      sourceId: nullableNonEmpty("Action source ID", evidence.sourceId),
      targetId: nullableNonEmpty("Action target ID", evidence.targetId),
      result: nonEmpty("Action result", evidence.result),
    }));
  }

  recordTransition(evidence: ArchiveLoopTransitionEvidence): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    pushBounded(receipt.transitions, Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      kind: oneOf("Transition kind", evidence.kind, [
        "resource", "placement", "cycle", "pulse", "night-outcome", "state-digest", "persistence",
      ] as const),
      before: nonEmpty("Transition before", evidence.before),
      after: nonEmpty("Transition after", evidence.after),
      detail: nullableNonEmpty("Transition detail", evidence.detail),
    }));
  }

  recordBoundary(evidence: ArchiveLoopBoundaryEvidence): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    const stage = oneOf("Boundary stage", evidence.stage, ARCHIVE_LOOP_BOUNDARY_STAGES);
    receipt.boundaries.set(stage, Object.freeze({
      stage,
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      stateDigest: nonEmpty("Boundary state digest", evidence.stateDigest),
      chunks: cloneChunks(evidence.chunks),
    }));
  }

  recordOwnerReload(evidence: ArchiveLoopOwnerReloadEvidence): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    const beforeUnload = nonEmpty("Before-unload state digest", evidence.beforeUnload);
    const afterReload = nonEmpty("After-reload state digest", evidence.afterReload);
    receipt.ownerReload = Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      ownerId: nonEmpty("Owner ID", evidence.ownerId),
      beforeUnload,
      afterReload,
      equal: beforeUnload === afterReload && evidence.equal,
    });
  }

  recordTiming(evidence: ArchiveLoopTimingSample): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    const milliseconds = nonNegativeFinite("Timing milliseconds", evidence.milliseconds);
    const sample = Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      name: oneOf("Timing name", evidence.name, ARCHIVE_LOOP_TIMING_NAMES),
      milliseconds,
    });
    const accumulator = receipt.timingAccumulators[evidence.name];
    accumulator.count += 1;
    accumulator.total += milliseconds;
    accumulator.max = Math.max(accumulator.max, milliseconds);
    pushBounded(receipt.timings, sample);
  }

  recordResources(evidence: ArchiveLoopResourceSample): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    pushBounded(receipt.resources, Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      fps: nonNegativeFinite("Rolling FPS", evidence.fps),
      frameP95Ms: nonNegativeFinite("Frame p95", evidence.frameP95Ms),
      framesOver25Ms: nonNegativeInteger("Frames over 25 ms", evidence.framesOver25Ms),
      rendererCalls: nonNegativeInteger("Renderer calls", evidence.rendererCalls),
      triangles: nonNegativeInteger("Triangles", evidence.triangles),
      geometries: nonNegativeInteger("Geometries", evidence.geometries),
      textures: nonNegativeInteger("Textures", evidence.textures),
      sceneObjects: nonNegativeInteger("Scene objects", evidence.sceneObjects),
      visibleInstances: nonNegativeInteger("Visible instances", evidence.visibleInstances),
      liveMaterials: nonNegativeInteger("Live materials", evidence.liveMaterials),
      activeChunks: nonNegativeInteger("Active chunks", evidence.activeChunks),
      desiredChunks: nonNegativeInteger("Desired chunks", evidence.desiredChunks),
      residentChunks: nonNegativeInteger("Resident chunks", evidence.residentChunks),
      collisionQueries: nonNegativeInteger("Collision queries", evidence.collisionQueries),
      collisionCorrections: nonNegativeInteger("Collision corrections", evidence.collisionCorrections),
    }));
  }

  recordIssue(evidence: ArchiveLoopIssueEvidence): void {
    const receipt = this.requireOpenReceipt();
    this.advanceEvidenceClock(receipt, evidence.fixedUpdate, evidence.timestampMs);
    pushBounded(receipt.issues, Object.freeze({
      fixedUpdate: receipt.lastFixedUpdate,
      timestampMs: receipt.lastTimestampMs,
      kind: oneOf("Issue kind", evidence.kind, ["browser", "runtime", "persistence"] as const),
      message: nonEmpty("Issue message", evidence.message),
    }));
  }

  recordLongTask(evidence: ArchiveLoopLongTaskEvidence): void {
    const receipt = this.requireOpenReceipt();
    pushBounded(receipt.longTasks, Object.freeze({
      timestampMs: finite("Long-task timestamp", evidence.timestampMs),
      durationMs: nonNegativeFinite("Long-task duration", evidence.durationMs),
      source: nonEmpty("Long-task source", evidence.source),
    }));
  }

  /** First Dawn must already be frozen at update 240 before settlement begins. */
  markFirstDawnFrozen(input: Readonly<{
    fixedUpdate: number;
    timestampMs: number;
    phaseUpdate: number;
    stateDigest: string;
  }>): void {
    const receipt = this.requireOpenReceipt();
    if (input.phaseUpdate !== 240) throw new RangeError("First Dawn receipt settlement requires phase update 240");
    if (receipt.frozenAtFixedUpdate !== null) throw new Error("First Dawn freeze is already recorded");
    this.advanceEvidenceClock(receipt, input.fixedUpdate, input.timestampMs);
    receipt.frozenAtFixedUpdate = receipt.lastFixedUpdate;
    receipt.frozenAtMs = receipt.lastTimestampMs;
    receipt.frozenStateDigest = nonEmpty("Frozen First Dawn state digest", input.stateDigest);
    receipt.status = "settling";
    receipt.settledFrames = [];
  }

  getLedger(): ArchiveLoopLedgerSnapshot {
    const snapshot: ArchiveLoopLedgerSnapshot = {
      ownership: "page-session-only",
      detail: "Begins at durable Ward Ember reveal, retains bounded transition evidence and literal 250 ms render prehistory, and completes at frozen First Dawn update 240 plus 30 contiguous stable rendered frames.",
      pageSessionId: this.pageSessionId,
      status: this.receipt?.status ?? "idle",
      renderedFrames: this.renderedFrames,
      receipt: this.receipt === null ? null : this.snapshotReceipt(this.receipt),
    };
    return deepFreeze(structuredClone(snapshot));
  }

  private requireOpenReceipt(): MutableArchiveLoopReceipt {
    if (this.receipt === null) throw new Error("Archive loop receipt has not begun at Ward Ember reveal");
    if (this.receipt.status === "completed") throw new Error("Archive loop receipt is already completed");
    return this.receipt;
  }

  private advanceEvidenceClock(
    receipt: MutableArchiveLoopReceipt,
    fixedUpdate: number,
    timestampMs: number,
  ): void {
    const update = nonNegativeInteger("Evidence fixed update", fixedUpdate);
    const timestamp = finite("Evidence timestamp", timestampMs);
    if (update < receipt.lastFixedUpdate) throw new RangeError("Archive receipt fixed update regressed");
    if (timestamp < receipt.startedAtMs) throw new RangeError("Archive receipt timestamp precedes reveal");
    if (timestamp < receipt.lastTimestampMs) throw new RangeError("Archive receipt timestamp regressed");
    receipt.lastFixedUpdate = update;
    receipt.lastTimestampMs = timestamp;
  }

  private selectPrehistoryFrames(revealAtMs: number): readonly RenderFrameRecord[] {
    const eligible = this.renderHistory.filter((frame) => frame.timestampMs <= revealAtMs);
    const threshold = revealAtMs - ARCHIVE_LOOP_RECEIPT_PREHISTORY_MS;
    let firstIndex = eligible.findIndex((frame) => frame.timestampMs >= threshold);
    if (firstIndex < 0) firstIndex = Math.max(0, eligible.length - 1);
    if (firstIndex > 0) firstIndex -= 1;
    return Object.freeze(eligible.slice(firstIndex));
  }

  private snapshotReceipt(receipt: MutableArchiveLoopReceipt): ArchiveLoopReceiptSnapshot {
    const timingSummary = Object.fromEntries(ARCHIVE_LOOP_TIMING_NAMES.map((name) => {
      const accumulator = receipt.timingAccumulators[name];
      const retained = receipt.timings.records
        .filter((sample) => sample.name === name)
        .map((sample) => sample.milliseconds)
        .sort((left, right) => left - right);
      return [name, Object.freeze({
        count: accumulator.count,
        mean: accumulator.count === 0 ? 0 : accumulator.total / accumulator.count,
        max: accumulator.max,
        retainedP95: percentile(retained, 0.95),
        retainedCount: retained.length,
        droppedCount: Math.max(0, accumulator.count - retained.length),
      })];
    })) as Record<ArchiveLoopTimingName, ArchiveLoopTimingSummary>;
    return Object.freeze({
      classification: receipt.classification,
      pageSessionId: receipt.pageSessionId,
      status: receipt.status,
      startedAtFixedUpdate: receipt.startedAtFixedUpdate,
      startedAtMs: receipt.startedAtMs,
      lastFixedUpdate: receipt.lastFixedUpdate,
      lastTimestampMs: receipt.lastTimestampMs,
      startStateDigest: receipt.startStateDigest,
      finalStateDigest: receipt.finalStateDigest,
      prehistory: receipt.prehistory,
      facts: Object.freeze([...receipt.facts.values()].sort((left, right) => left.id.localeCompare(right.id))),
      conservation: receipt.conservation,
      combatCrossReferences: Object.freeze([...receipt.combatCrossReferences.values()].sort(
        (left, right) => left.encounter.localeCompare(right.encounter),
      )),
      boundaries: Object.freeze(ARCHIVE_LOOP_BOUNDARY_STAGES
        .map((stage) => receipt.boundaries.get(stage))
        .filter((value): value is ArchiveLoopBoundaryEvidence => value !== undefined)),
      ownerReload: receipt.ownerReload,
      inputs: snapshotBounded(receipt.inputs),
      actions: snapshotBounded(receipt.actions),
      transitions: snapshotBounded(receipt.transitions),
      timings: snapshotBounded(receipt.timings),
      timingSummary: Object.freeze(timingSummary),
      resources: snapshotBounded(receipt.resources),
      issues: snapshotBounded(receipt.issues),
      longTasks: snapshotBounded(receipt.longTasks),
      dawnSettlement: Object.freeze({
        requiredFrames: ARCHIVE_LOOP_RECEIPT_SETTLED_FRAMES,
        frozenAtFixedUpdate: receipt.frozenAtFixedUpdate,
        frozenAtMs: receipt.frozenAtMs,
        stateDigest: receipt.frozenStateDigest,
        contiguousStableFrames: receipt.settledFrames.length,
        completedAtRenderedFrame: receipt.completedAtRenderedFrame,
        completedAtMs: receipt.completedAtMs,
        frames: Object.freeze([...receipt.settledFrames]),
      }),
    });
  }
}

function bounded<T>(capacity: number): MutableBoundedEvidence<T> {
  return { capacity, totalCount: 0, records: [] };
}

function pushBounded<T>(buffer: MutableBoundedEvidence<T>, value: T): void {
  buffer.totalCount += 1;
  buffer.records.push(value);
  if (buffer.records.length > buffer.capacity) buffer.records.shift();
}

function snapshotBounded<T>(buffer: MutableBoundedEvidence<T>): BoundedArchiveLoopEvidence<T> {
  return Object.freeze({
    capacity: buffer.capacity,
    totalCount: buffer.totalCount,
    droppedCount: Math.max(0, buffer.totalCount - buffer.records.length),
    records: Object.freeze([...buffer.records]),
  });
}

function cloneFact(value: ArchiveLoopFactEvidence): ArchiveLoopFactEvidence {
  return Object.freeze({
    id: nonEmpty("Archive fact ID", value.id),
    digest: nonEmpty("Archive fact digest", value.digest),
    owner: Object.freeze({
      x: integer("Archive fact owner x", value.owner.x),
      z: integer("Archive fact owner z", value.owner.z),
    }),
    residentRevision: nonNegativeInteger("Archive fact resident revision", value.residentRevision),
    valid: Boolean(value.valid),
    validationIssues: Object.freeze(value.validationIssues.map((issue) => nonEmpty("Fact validation issue", issue))),
  });
}

function cloneChunks(value: ArchiveLoopChunkSnapshot): ArchiveLoopChunkSnapshot {
  const sortedUnique = (label: string, values: readonly string[]) => Object.freeze(
    [...new Set(values.map((item) => nonEmpty(label, item)))].sort(),
  );
  return Object.freeze({
    active: sortedUnique("Active chunk key", value.active),
    desired: sortedUnique("Desired chunk key", value.desired),
    resident: sortedUnique("Resident chunk key", value.resident),
    continuityFailures: nonNegativeInteger("Continuity failures", value.continuityFailures),
  });
}

function summarizePrehistory(
  revealAtMs: number,
  frames: readonly RenderFrameRecord[],
): ArchiveLoopPrehistory {
  const first = frames[0] ?? null;
  const coveredMs = first === null ? 0 : revealAtMs - first.timestampMs;
  return Object.freeze({
    status: coveredMs >= ARCHIVE_LOOP_RECEIPT_PREHISTORY_MS ? "complete" : "startup-shortfall",
    requestedMs: ARCHIVE_LOOP_RECEIPT_PREHISTORY_MS,
    revealAtMs,
    windowStartedAtMs: first?.timestampMs ?? null,
    coveredMs,
    samples: Object.freeze(frames.map((frame) => toFrameSample(frame, null, null))),
  });
}

function toFrameSample(
  frame: RenderFrameRecord,
  stable: boolean | null,
  stateDigest: string | null,
): ArchiveLoopFrameSample {
  return Object.freeze({ ...frame, stable, stateDigest });
}

function percentile(values: readonly number[], quantile: number): number {
  if (values.length === 0) return 0;
  const index = Math.max(0, Math.ceil(values.length * quantile) - 1);
  return values[index] ?? values[values.length - 1] ?? 0;
}

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite`);
  return value;
}

function nonNegativeFinite(label: string, value: number): number {
  const result = finite(label, value);
  if (result < 0) throw new RangeError(`${label} cannot be negative`);
  return result;
}

function integer(label: string, value: number): number {
  if (!Number.isInteger(value)) throw new TypeError(`${label} must be an integer`);
  return value;
}

function nonNegativeInteger(label: string, value: number): number {
  const result = integer(label, value);
  if (result < 0) throw new RangeError(`${label} cannot be negative`);
  return result;
}

function binaryCount(label: string, value: number): number {
  const result = nonNegativeInteger(label, value);
  if (result > 1) throw new RangeError(`${label} cannot exceed one`);
  return result;
}

function nonEmpty(label: string, value: string): string {
  if (!value.trim()) throw new TypeError(`${label} cannot be empty`);
  return value;
}

function nullableNonEmpty(label: string, value: string | null): string | null {
  return value === null ? null : nonEmpty(label, value);
}

function oneOf<T extends string>(label: string, value: T, values: readonly T[]): T {
  if (!values.includes(value)) throw new TypeError(`${label} is not recognized: ${String(value)}`);
  return value;
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  return value;
}
