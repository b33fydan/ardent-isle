import {
  ENEMY_PHASES,
  type CombatEvent,
  type CombatSocketDefinition,
  type DirectionalHitVolume,
  type EnemyPhase,
  type PlayerCombatIntent,
} from "../combat/types.ts";

/*
 * Runtime-owned combat evidence only. This ledger observes already-resolved
 * input, controller, streaming, persistence, and performance truth. It never
 * chooses a target, resolves a hit, advances a phase, or writes gameplay state.
 */

export const COMBAT_RECEIPT_CAPACITY = 16 as const;
export const COMBAT_RECEIPT_PREHISTORY_MS = 250 as const;
export const COMBAT_RECEIPT_SETTLED_FRAMES = 30 as const;

const RENDER_HISTORY_MS = 1_000;

export const COMBAT_RECEIPT_PLAYER_PHASES = Object.freeze([
  "Grounded",
  "Seeking",
  "Firing",
  "Pulling",
  "Landing",
  "Falling",
  "Recovering",
  "AttackWindup",
  "AttackActive",
  "AttackRecovery",
  "Dodging",
  "Hitstun",
] as const);

export type CombatReceiptPlayerPhase = (typeof COMBAT_RECEIPT_PLAYER_PHASES)[number];
export type CombatReceiptStatus = "tracking" | "settling" | "completed";
export type CombatReceiptInputSource = "keyboard" | "gamepad";

export interface CombatReceiptButtonEdges {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly released: boolean;
}

export interface CombatReceiptInputEdges {
  readonly primary: CombatReceiptButtonEdges;
  readonly dodge: CombatReceiptButtonEdges;
  readonly grapple: CombatReceiptButtonEdges;
}

export interface CombatReceiptInputSample {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly inputSource: CombatReceiptInputSource;
  readonly edges: CombatReceiptInputEdges;
}

export interface CombatReceiptEncounterTruth {
  readonly id: string;
  readonly digest: string;
  readonly enemyId: string;
  readonly ownerChunk: Readonly<{ x: number; z: number }>;
}

export interface CombatReceiptPlayerPhaseStamp {
  readonly phase: CombatReceiptPlayerPhase;
  readonly fixedUpdate: number;
  readonly timestampMs: number;
}

export interface CombatReceiptEnemyPhaseStamp {
  readonly phase: EnemyPhase;
  readonly fixedUpdate: number;
  readonly timestampMs: number;
}

export interface CombatReceiptChunkSnapshot {
  readonly active: readonly string[];
  readonly desired: readonly string[];
  readonly resident: readonly string[];
}

export type CombatReceiptChunkStage = "aggro" | "defeat";

export interface CombatReceiptResidentIntegritySnapshot {
  readonly revision: number;
  readonly ownerChunkKey: string;
  readonly ownerResident: boolean;
  readonly definitionDigest: string | null;
  readonly inspectedRecordCount: number;
  readonly duplicateCount: number;
  readonly missingCount: number;
  readonly sourceOwnershipMismatchCount: number;
  readonly definitionMismatchCount: number;
  readonly metadataDigestMismatchCount: number;
  readonly geometryDigestMismatchCount: number;
  readonly residencyMismatchCount: number;
  readonly transformMismatchCount: number;
}

export type CombatReceiptResidentIntegrityStage =
  | "aggro"
  | "defeat"
  | "beforeUnload"
  | "afterReload";

export interface CombatReceiptStateDigestTransition {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly before: string;
  readonly after: string;
}

export interface CombatReceiptReloadComparison {
  readonly beforeUnload: string;
  readonly afterReload: string;
  readonly equal: boolean;
}

export type CombatReceiptAttackKind = "player-primary" | "enemy-close-strike";

export interface CombatReceiptAttackEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly kind: CombatReceiptAttackKind;
  readonly sourceId: string;
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2 | null;
  readonly lockedFacing: Readonly<{ x: number; z: number }>;
  readonly hitVolume: DirectionalHitVolume | null;
}

export const COMBAT_RECEIPT_HIT_RESULTS = Object.freeze([
  "damage",
  "miss",
  "invulnerable",
  "ward-block",
  "outside-volume",
  "phase-immune",
  "hitstun-suppressed",
] as const);

export type CombatReceiptHitResult = (typeof COMBAT_RECEIPT_HIT_RESULTS)[number];

export interface CombatReceiptHitEvidence {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly sourceId: string;
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2 | null;
  readonly hitVolume: DirectionalHitVolume;
  readonly result: CombatReceiptHitResult;
  readonly dodgeInvulnerable: boolean;
  readonly healthBefore: number;
  readonly healthAfter: number;
}

/** Stable socket identity. Per-attempt dynamic socket positions live below. */
export interface CombatReceiptSocketTruth {
  readonly kind: "fixed-combat-socket";
  readonly id: string;
  readonly encounterId: string;
  readonly encounterDigest: string;
  readonly enemyId: string;
  readonly digest: string;
  readonly ownerChunk: Readonly<{ x: number; z: number }>;
}

export interface CombatReceiptGrappleAttemptTruth {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly grappleReceiptId: string;
  readonly combatAttemptId: number;
  readonly socket: CombatSocketDefinition;
}

export const COMBAT_RECEIPT_TIMING_NAMES = Object.freeze([
  "targetQuery",
  "grappleUpdate",
  "actionUpdate",
  "encounterUpdate",
  "renderSubmit",
  "workerBuild",
  "mainThreadCommit",
  "collision",
] as const);

export type CombatReceiptTimingName = (typeof COMBAT_RECEIPT_TIMING_NAMES)[number];

export interface CombatReceiptTimingSampleInput {
  readonly name: CombatReceiptTimingName;
  readonly milliseconds: number;
}

export interface CombatReceiptTimingSample extends CombatReceiptTimingSampleInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
}

export interface CombatReceiptTimingEvidence {
  readonly thresholdMs: number | null;
  samples: CombatReceiptTimingSample[];
  sampleCount: number;
  last: number;
  mean: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  overThresholdCount: number | null;
}

export interface CombatReceiptResourceSampleInput {
  readonly frame: Readonly<{
    fps: number;
    p95Ms: number;
    framesOver25Ms: number;
  }>;
  readonly renderer: Readonly<{
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  }>;
  readonly scene: Readonly<{
    objects: number;
    visibleInstances: number;
    liveMaterials: number;
  }>;
  readonly chunks: Readonly<{
    active: number;
    desired: number;
    resident: number;
  }>;
  readonly collision: Readonly<{
    queries: number;
    corrections: number;
    milliseconds: number;
  }>;
}

export interface CombatReceiptResourceSample extends CombatReceiptResourceSampleInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
}

export interface CombatReceiptIssueStamp {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly message: string;
}

export interface CombatReceiptFrameSample {
  readonly renderedFrame: number;
  readonly timestampMs: number;
  readonly intervalMs: number | null;
  readonly phase: "pre-aggro" | "post-aggro";
  readonly settledResidentStable: boolean | null;
}

export interface CombatReceiptPrehistory {
  readonly status: "complete" | "startup-shortfall";
  readonly reason: string;
  readonly requestedMs: 250;
  readonly aggroAtMs: number;
  readonly windowStartedAtMs: number | null;
  readonly coveredMs: number;
  readonly frameCount: number;
}

export interface CombatReceiptFrameWindow {
  status: CombatReceiptStatus;
  reason: string;
  readonly aggroAtMs: number;
  completedAtMs: number | null;
  preAggroDurationMs: number;
  postAggroDurationMs: number;
  totalWindowDurationMs: number;
  frameSampleCount: number;
  intervalSampleCount: number;
  samples: CombatReceiptFrameSample[];
  intervalMs: {
    mean: number;
    p50: number;
    p95: number;
    p99: number;
    max: number;
  };
  framesOver16_7Ms: number;
  framesOver20Ms: number;
  framesOver25Ms: number;
  framesOver33Ms: number;
  framesOver50Ms: number;
}

export type CombatReceiptOutcomeKind = "defeated" | "reset" | "aborted";

export interface CombatEncounterReceipt {
  readonly id: string;
  status: CombatReceiptStatus;
  readonly classification: "production-combat-encounter";
  readonly encounter: CombatReceiptEncounterTruth;
  readonly inputSource: CombatReceiptInputSource;
  readonly fixedUpdates: {
    readonly started: number;
    lastUpdated: number;
    finalized: number | null;
  };
  readonly timestamps: {
    readonly aggro: number;
    lastUpdated: number;
    finalized: number | null;
  };
  inputSamples: CombatReceiptInputSample[];
  readonly phases: {
    player: CombatReceiptPlayerPhaseStamp[];
    enemy: CombatReceiptEnemyPhaseStamp[];
  };
  intents: PlayerCombatIntent[];
  events: CombatEvent[];
  attacks: CombatReceiptAttackEvidence[];
  hits: CombatReceiptHitEvidence[];
  socket: CombatReceiptSocketTruth | null;
  grappleAttempts: CombatReceiptGrappleAttemptTruth[];
  readonly chunks: {
    aggro: CombatReceiptChunkSnapshot;
    defeat: CombatReceiptChunkSnapshot | null;
  };
  readonly residentIntegrity: {
    aggro: CombatReceiptResidentIntegritySnapshot;
    defeat: CombatReceiptResidentIntegritySnapshot | null;
    beforeUnload: CombatReceiptResidentIntegritySnapshot | null;
    afterReload: CombatReceiptResidentIntegritySnapshot | null;
  };
  readonly stateDigests: {
    transitions: CombatReceiptStateDigestTransition[];
    defeat: string | null;
    reload: CombatReceiptReloadComparison | null;
  };
  readonly timings: Record<CombatReceiptTimingName, CombatReceiptTimingEvidence>;
  resourceSamples: CombatReceiptResourceSample[];
  continuityFailures: CombatReceiptIssueStamp[];
  errors: CombatReceiptIssueStamp[];
  readonly outcome: {
    kind: CombatReceiptOutcomeKind | null;
    reason: string | null;
    finalStateDigest: string | null;
    finalizedAtMs: number | null;
  };
  readonly prehistory: CombatReceiptPrehistory;
  readonly frameWindow: CombatReceiptFrameWindow;
  settledFrames: number;
  readonly requiredSettledFrames: 30;
  completedAtRenderedFrame: number | null;
}

export interface CombatReceiptLedgerSnapshot {
  readonly status: "runtime-owned";
  readonly detail: string;
  readonly capacity: 16;
  readonly requestedPrehistoryMs: 250;
  readonly requiredSettledFrames: 30;
  readonly renderedFrames: number;
  readonly receiptCount: number;
  readonly trackingCount: number;
  readonly settlingCount: number;
  readonly completedCount: number;
  readonly activeEncounterReceiptId: string | null;
  readonly benchmarkEncounterReceiptId: string | null;
  readonly gates: {
    readonly frameP95Ms: 20;
    readonly actionFrameMaximumMs: 25;
    readonly targetQueryP95Ms: 0.25;
    readonly grappleUpdateP95Ms: 0.5;
    readonly encounterUpdateP95Ms: 0.75;
    readonly rendererCalls: 47;
    readonly preferredTriangles: 12676;
    readonly absoluteTriangles: 15000;
    readonly preferredSceneObjects: 94;
    readonly absoluteSceneObjects: 96;
    readonly preferredLiveMaterials: 4;
    readonly absoluteLiveMaterials: 5;
  };
  readonly receipts: CombatEncounterReceipt[];
}

type EncounterAggroEvent = Extract<CombatEvent, { kind: "encounter-aggro" }>;

export interface BeginCombatEncounterInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly inputSource: CombatReceiptInputSource;
  readonly edges: CombatReceiptInputEdges;
  readonly encounter: CombatReceiptEncounterTruth;
  readonly aggroEvent: EncounterAggroEvent;
  readonly playerPhase: CombatReceiptPlayerPhase;
  readonly enemyPhase: EnemyPhase;
  readonly stateDigestBefore: string;
  readonly stateDigestAfter: string;
  readonly chunkSnapshot: CombatReceiptChunkSnapshot;
  readonly residentIntegrity: CombatReceiptResidentIntegritySnapshot;
}

export interface CombatReceiptGrappleAttemptInput {
  readonly grappleReceiptId: string;
  readonly combatAttemptId: number;
  readonly socket: CombatSocketDefinition;
}

export interface CombatReceiptAttackInput {
  readonly kind: CombatReceiptAttackKind;
  readonly sourceId: string;
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2 | null;
  readonly lockedFacing: Readonly<{ x: number; z: number }>;
  readonly hitVolume: DirectionalHitVolume | null;
}

export interface CombatReceiptHitInput {
  readonly sourceId: string;
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2 | null;
  readonly hitVolume: DirectionalHitVolume;
  readonly result: CombatReceiptHitResult;
  readonly dodgeInvulnerable: boolean;
  readonly healthBefore: number;
  readonly healthAfter: number;
}

export interface UpdateCombatEncounterInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly input?: Readonly<{
    inputSource: CombatReceiptInputSource;
    edges: CombatReceiptInputEdges;
  }>;
  readonly playerPhases?: readonly CombatReceiptPlayerPhase[];
  readonly enemyPhases?: readonly EnemyPhase[];
  readonly intents?: readonly PlayerCombatIntent[];
  readonly events?: readonly CombatEvent[];
  readonly attacks?: readonly CombatReceiptAttackInput[];
  readonly hits?: readonly CombatReceiptHitInput[];
  readonly lockSocket?: CombatSocketDefinition;
  readonly grappleAttempts?: readonly CombatReceiptGrappleAttemptInput[];
  readonly chunkSnapshots?: readonly Readonly<{
    stage: CombatReceiptChunkStage;
    snapshot: CombatReceiptChunkSnapshot;
  }>[];
  readonly residentIntegrity?: readonly Readonly<{
    stage: CombatReceiptResidentIntegrityStage;
    snapshot: CombatReceiptResidentIntegritySnapshot;
  }>[];
  readonly stateTransitions?: readonly Readonly<{
    before: string;
    after: string;
  }>[];
  readonly defeatStateDigest?: string;
  readonly reloadComparison?: Readonly<{
    beforeUnload: string;
    afterReload: string;
  }>;
  readonly timingSamples?: readonly CombatReceiptTimingSampleInput[];
  readonly resourceSamples?: readonly CombatReceiptResourceSampleInput[];
  readonly continuityFailures?: readonly string[];
  readonly errors?: readonly string[];
}

export interface FinalizeCombatEncounterInput {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly outcome: CombatReceiptOutcomeKind;
  readonly reason?: string | null;
  readonly finalStateDigest: string;
}

interface RenderFrameRecord {
  readonly renderedFrame: number;
  readonly timestampMs: number;
  readonly intervalMs: number | null;
}

const EVENT_KINDS = Object.freeze([
  "encounter-aggro",
  "enemy-phase-changed",
  "enemy-attack-started",
  "enemy-contact",
  "player-strike-miss",
  "enemy-damaged",
  "ward-block",
  "grapple-interrupt",
  "enemy-defeated",
  "encounter-reset",
  "persistence-quarantined",
] as const);

const INTENT_KINDS = Object.freeze([
  "player-strike",
  "enemy-contact-resolution",
  "grapple-interrupt",
  "player-zero-health-reset",
] as const);

const TIMING_THRESHOLDS: Readonly<Record<CombatReceiptTimingName, number | null>> = Object.freeze({
  targetQuery: 0.25,
  grappleUpdate: 0.5,
  actionUpdate: null,
  encounterUpdate: 0.75,
  renderSubmit: null,
  workerBuild: null,
  mainThreadCommit: null,
  collision: null,
});

export class CombatReceiptLedger {
  private readonly receipts: CombatEncounterReceipt[] = [];
  private readonly renderHistory: RenderFrameRecord[] = [];
  private encounterSequence = 0;
  private renderedFrames = 0;
  private lastRenderedAtMs: number | null = null;
  private activeEncounterReceiptId: string | null = null;
  private benchmarkEncounterReceiptId: string | null = null;

  /** Called once immediately after a real production render submission. */
  noteRenderedFrame(timestampMs: number, encounterSettledAndResidentStable: boolean): void {
    const timestamp = finite("Rendered-frame timestamp", timestampMs);
    const settled = booleanValue(
      "Rendered-frame settled/resident-stable flag",
      encounterSettledAndResidentStable,
    );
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
      receipt.frameWindow.samples.push(toFrameSample(frame, "post-aggro", settled));
      if (receipt.status === "settling") {
        receipt.settledFrames = settled ? receipt.settledFrames + 1 : 0;
        if (receipt.settledFrames === COMBAT_RECEIPT_SETTLED_FRAMES) {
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

  beginEncounter(input: BeginCombatEncounterInput): string {
    if (this.activeEncounterReceiptId !== null) {
      throw new Error(
        `Cannot begin a combat encounter while ${this.activeEncounterReceiptId} is still active`,
      );
    }

    const fixedUpdate = nonNegativeInteger("Encounter fixedUpdate", input.fixedUpdate);
    const timestampMs = finite("Encounter timestampMs", input.timestampMs);
    if (this.lastRenderedAtMs !== null && timestampMs < this.lastRenderedAtMs) {
      throw new RangeError("Encounter aggro timestamp cannot precede the latest rendered frame");
    }
    const encounter = cloneEncounterTruth(input.encounter);
    const inputSource = closedInputSource(input.inputSource);
    const prehistoryFrames = this.selectPrehistoryFrames(timestampMs);
    const prehistory = summarizePrehistory(timestampMs, prehistoryFrames);
    const aggroEvent = cloneAggroEvent(input.aggroEvent, encounter, fixedUpdate);
    const stateTransition = cloneStateTransition(
      fixedUpdate,
      timestampMs,
      input.stateDigestBefore,
      input.stateDigestAfter,
    );

    // Validate the full begin payload before capacity pruning so malformed
    // evidence can never evict a completed receipt.
    const inputSample = cloneInputSample(fixedUpdate, timestampMs, inputSource, input.edges);
    const playerPhase = clonePlayerPhaseStamp(input.playerPhase, fixedUpdate, timestampMs);
    const enemyPhase = cloneEnemyPhaseStamp(input.enemyPhase, fixedUpdate, timestampMs);
    const chunkSnapshot = cloneChunkSnapshot(input.chunkSnapshot);
    const residentIntegrity = cloneResidentIntegrity(input.residentIntegrity);
    this.ensureCapacityForNewEncounter();

    this.encounterSequence += 1;
    const id = `combat-encounter-${this.encounterSequence}`;
    const receipt: CombatEncounterReceipt = {
      id,
      status: "tracking",
      classification: "production-combat-encounter",
      encounter,
      inputSource,
      fixedUpdates: { started: fixedUpdate, lastUpdated: fixedUpdate, finalized: null },
      timestamps: { aggro: timestampMs, lastUpdated: timestampMs, finalized: null },
      inputSamples: [inputSample],
      phases: {
        player: [playerPhase],
        enemy: [enemyPhase],
      },
      intents: [],
      events: [aggroEvent],
      attacks: [],
      hits: [],
      socket: null,
      grappleAttempts: [],
      chunks: {
        aggro: chunkSnapshot,
        defeat: null,
      },
      residentIntegrity: {
        aggro: residentIntegrity,
        defeat: null,
        beforeUnload: null,
        afterReload: null,
      },
      stateDigests: {
        transitions: [stateTransition],
        defeat: null,
        reload: null,
      },
      timings: createTimingEvidenceRecord(),
      resourceSamples: [],
      continuityFailures: [],
      errors: [],
      outcome: {
        kind: null,
        reason: null,
        finalStateDigest: null,
        finalizedAtMs: null,
      },
      prehistory,
      frameWindow: createFrameWindow(timestampMs, prehistoryFrames),
      settledFrames: 0,
      requiredSettledFrames: COMBAT_RECEIPT_SETTLED_FRAMES,
      completedAtRenderedFrame: null,
    };
    this.receipts.push(receipt);
    this.activeEncounterReceiptId = id;
    return id;
  }

  updateEncounter(receiptId: string, update: UpdateCombatEncounterInput): void {
    const index = this.requireActiveReceiptIndex(receiptId);
    const receipt = mutableCopy(this.receipts[index] as CombatEncounterReceipt);
    const fixedUpdate = assertFixedUpdateProgress(receipt, update.fixedUpdate);
    const timestampMs = assertTimestampProgress(receipt, update.timestampMs);

    if (update.input) {
      receipt.inputSamples.push(cloneInputSample(
        fixedUpdate,
        timestampMs,
        update.input.inputSource,
        update.input.edges,
      ));
    }
    for (const phase of update.playerPhases ?? []) {
      receipt.phases.player.push(clonePlayerPhaseStamp(phase, fixedUpdate, timestampMs));
    }
    for (const phase of update.enemyPhases ?? []) {
      receipt.phases.enemy.push(cloneEnemyPhaseStamp(phase, fixedUpdate, timestampMs));
    }

    if (update.lockSocket) lockSocketTruth(receipt, update.lockSocket);
    for (const attempt of update.grappleAttempts ?? []) {
      recordGrappleAttempt(receipt, fixedUpdate, timestampMs, attempt);
    }
    for (const intent of update.intents ?? []) {
      receipt.intents.push(cloneCombatIntent(receipt, fixedUpdate, intent));
    }
    for (const event of update.events ?? []) {
      receipt.events.push(cloneCombatEvent(receipt, fixedUpdate, event));
    }
    for (const attack of update.attacks ?? []) {
      receipt.attacks.push(cloneAttackEvidence(fixedUpdate, timestampMs, attack));
    }
    for (const hit of update.hits ?? []) {
      receipt.hits.push(cloneHitEvidence(fixedUpdate, timestampMs, hit));
    }

    for (const evidence of update.chunkSnapshots ?? []) {
      recordChunkSnapshot(receipt, evidence.stage, evidence.snapshot);
    }
    for (const evidence of update.residentIntegrity ?? []) {
      recordResidentIntegrity(receipt, evidence.stage, evidence.snapshot);
    }
    for (const transition of update.stateTransitions ?? []) {
      recordStateTransition(receipt, cloneStateTransition(
        fixedUpdate,
        timestampMs,
        transition.before,
        transition.after,
      ));
    }
    if (update.defeatStateDigest !== undefined) {
      recordSetOnceString(
        receipt.stateDigests,
        "defeat",
        "Defeat state digest",
        update.defeatStateDigest,
      );
    }
    if (update.reloadComparison) {
      recordReloadComparison(receipt, update.reloadComparison);
    }

    for (const sample of update.timingSamples ?? []) {
      recordTimingSample(receipt, fixedUpdate, timestampMs, sample);
    }
    for (const sample of update.resourceSamples ?? []) {
      receipt.resourceSamples.push(cloneResourceSample(fixedUpdate, timestampMs, sample));
    }
    for (const message of update.continuityFailures ?? []) {
      receipt.continuityFailures.push(cloneIssueStamp(fixedUpdate, timestampMs, message));
    }
    for (const message of update.errors ?? []) {
      receipt.errors.push(cloneIssueStamp(fixedUpdate, timestampMs, message));
    }

    receipt.fixedUpdates.lastUpdated = fixedUpdate;
    receipt.timestamps.lastUpdated = timestampMs;
    this.receipts[index] = receipt;
  }

  finalizeEncounter(receiptId: string, input: FinalizeCombatEncounterInput): void {
    const index = this.requireActiveReceiptIndex(receiptId);
    const receipt = mutableCopy(this.receipts[index] as CombatEncounterReceipt);
    const fixedUpdate = assertFixedUpdateProgress(receipt, input.fixedUpdate);
    const timestampMs = assertTimestampProgress(receipt, input.timestampMs);
    const outcome = closedOutcomeKind(input.outcome);

    if (outcome === "defeated") {
      if (receipt.chunks.defeat === null) {
        throw new Error("A defeated combat receipt requires its defeat chunk snapshot");
      }
      if (receipt.residentIntegrity.defeat === null) {
        throw new Error("A defeated combat receipt requires its defeat resident integrity");
      }
      if (receipt.stateDigests.defeat === null) {
        throw new Error("A defeated combat receipt requires its defeat state digest");
      }
      if (!receipt.events.some((event) => event.kind === "enemy-defeated")) {
        throw new Error("A defeated combat receipt requires an enemy-defeated event");
      }
    }

    receipt.fixedUpdates.lastUpdated = fixedUpdate;
    receipt.fixedUpdates.finalized = fixedUpdate;
    receipt.timestamps.lastUpdated = timestampMs;
    receipt.timestamps.finalized = timestampMs;
    receipt.outcome.kind = outcome;
    receipt.outcome.reason = nullableNonEmpty("Combat outcome reason", input.reason ?? null);
    receipt.outcome.finalStateDigest = nonEmpty("Final state digest", input.finalStateDigest);
    receipt.outcome.finalizedAtMs = timestampMs;
    receipt.status = "settling";
    receipt.frameWindow.status = "settling";
    receipt.frameWindow.reason = (
      "Encounter outcome is closed; awaiting 30 contiguous settled, resident-stable rendered frames."
    );
    this.receipts[index] = receipt;
    this.activeEncounterReceiptId = null;
  }

  /** Pins one receipt against capacity pruning while a benchmark consumes it. */
  setBenchmarkEncounter(receiptId: string | null): void {
    if (receiptId !== null && !this.receipts.some((receipt) => receipt.id === receiptId)) {
      throw new Error(`Unknown combat encounter receipt: ${receiptId}`);
    }
    this.benchmarkEncounterReceiptId = receiptId;
  }

  getLedger(): CombatReceiptLedgerSnapshot {
    const snapshot: CombatReceiptLedgerSnapshot = {
      status: "runtime-owned",
      detail: "Receipts begin on production encounter aggro, retain literal rendered-frame evidence from at least 250 ms before aggro, and complete on exactly the 30th contiguous settled, resident-stable rendered frame.",
      capacity: COMBAT_RECEIPT_CAPACITY,
      requestedPrehistoryMs: COMBAT_RECEIPT_PREHISTORY_MS,
      requiredSettledFrames: COMBAT_RECEIPT_SETTLED_FRAMES,
      renderedFrames: this.renderedFrames,
      receiptCount: this.receipts.length,
      trackingCount: this.receipts.filter((receipt) => receipt.status === "tracking").length,
      settlingCount: this.receipts.filter((receipt) => receipt.status === "settling").length,
      completedCount: this.receipts.filter((receipt) => receipt.status === "completed").length,
      activeEncounterReceiptId: this.activeEncounterReceiptId,
      benchmarkEncounterReceiptId: this.benchmarkEncounterReceiptId,
      gates: {
        frameP95Ms: 20,
        actionFrameMaximumMs: 25,
        targetQueryP95Ms: 0.25,
        grappleUpdateP95Ms: 0.5,
        encounterUpdateP95Ms: 0.75,
        rendererCalls: 47,
        preferredTriangles: 12_676,
        absoluteTriangles: 15_000,
        preferredSceneObjects: 94,
        absoluteSceneObjects: 96,
        preferredLiveMaterials: 4,
        absoluteLiveMaterials: 5,
      },
      receipts: this.receipts,
    };
    return JSON.parse(JSON.stringify(snapshot)) as CombatReceiptLedgerSnapshot;
  }

  private requireActiveReceiptIndex(receiptId: string): number {
    const index = this.receipts.findIndex((candidate) => candidate.id === receiptId);
    if (index < 0) throw new Error(`Unknown combat encounter receipt: ${receiptId}`);
    const receipt = this.receipts[index];
    if (receipt?.status !== "tracking" || this.activeEncounterReceiptId !== receiptId) {
      throw new Error(`Combat encounter receipt ${receiptId} is not active`);
    }
    return index;
  }

  private ensureCapacityForNewEncounter(): void {
    while (this.receipts.length >= COMBAT_RECEIPT_CAPACITY) {
      const removableIndex = this.receipts.findIndex((receipt) => (
        receipt.status === "completed" && receipt.id !== this.benchmarkEncounterReceiptId
      ));
      if (removableIndex < 0) {
        throw new Error(
          "Combat receipt capacity is full of active, settling, or benchmark-protected evidence",
        );
      }
      this.receipts.splice(removableIndex, 1);
    }
  }

  private selectPrehistoryFrames(aggroAtMs: number): readonly RenderFrameRecord[] {
    const threshold = aggroAtMs - COMBAT_RECEIPT_PREHISTORY_MS;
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
      .filter((frame) => frame.timestampMs <= aggroAtMs);
  }
}

function cloneEncounterTruth(source: CombatReceiptEncounterTruth): CombatReceiptEncounterTruth {
  return Object.freeze({
    id: nonEmpty("Encounter ID", source.id),
    digest: nonEmpty("Encounter digest", source.digest),
    enemyId: nonEmpty("Enemy ID", source.enemyId),
    ownerChunk: Object.freeze({
      x: integer("Encounter owner chunk x", source.ownerChunk.x),
      z: integer("Encounter owner chunk z", source.ownerChunk.z),
    }),
  });
}

function cloneInputSample(
  fixedUpdate: number,
  timestampMs: number,
  inputSource: CombatReceiptInputSource,
  edges: CombatReceiptInputEdges,
): CombatReceiptInputSample {
  const cloneButton = (label: string, source: CombatReceiptButtonEdges): CombatReceiptButtonEdges => (
    Object.freeze({
      held: booleanValue(`${label} held`, source.held),
      pressed: booleanValue(`${label} pressed`, source.pressed),
      released: booleanValue(`${label} released`, source.released),
    })
  );
  return Object.freeze({
    fixedUpdate,
    timestampMs,
    inputSource: closedInputSource(inputSource),
    edges: Object.freeze({
      primary: cloneButton("Primary", edges.primary),
      dodge: cloneButton("Dodge", edges.dodge),
      grapple: cloneButton("Grapple", edges.grapple),
    }),
  });
}

function clonePlayerPhaseStamp(
  phase: CombatReceiptPlayerPhase,
  fixedUpdate: number,
  timestampMs: number,
): CombatReceiptPlayerPhaseStamp {
  if (!COMBAT_RECEIPT_PLAYER_PHASES.includes(phase)) {
    throw new TypeError(`Unknown combat player phase: ${phase}`);
  }
  return Object.freeze({ phase, fixedUpdate, timestampMs });
}

function cloneEnemyPhaseStamp(
  phase: EnemyPhase,
  fixedUpdate: number,
  timestampMs: number,
): CombatReceiptEnemyPhaseStamp {
  if (!ENEMY_PHASES.includes(phase)) throw new TypeError(`Unknown enemy phase: ${phase}`);
  return Object.freeze({ phase, fixedUpdate, timestampMs });
}

function cloneAggroEvent(
  source: EncounterAggroEvent,
  encounter: CombatReceiptEncounterTruth,
  fixedUpdate: number,
): EncounterAggroEvent {
  const clone = cloneJsonSafe<EncounterAggroEvent>("Aggro event", source);
  if (clone.kind !== "encounter-aggro") throw new TypeError("Combat receipt must begin with aggro");
  validateEventBase(clone, encounter, fixedUpdate);
  if (clone.enemyId !== encounter.enemyId) throw new TypeError("Aggro event enemy does not match encounter truth");
  return clone;
}

function cloneCombatIntent(
  receipt: CombatEncounterReceipt,
  fixedUpdate: number,
  source: PlayerCombatIntent,
): PlayerCombatIntent {
  const kind = (source as { kind?: unknown }).kind;
  if (typeof kind !== "string" || !INTENT_KINDS.includes(kind as (typeof INTENT_KINDS)[number])) {
    throw new TypeError(`Unknown combat intent kind: ${String(kind)}`);
  }
  const intent = cloneJsonSafe<PlayerCombatIntent>("Combat intent", source);
  if (nonNegativeInteger("Combat intent fixedUpdate", intent.fixedUpdate) !== fixedUpdate) {
    throw new RangeError("Combat intent fixedUpdate must match the receipt update");
  }
  switch (intent.kind) {
    case "player-strike":
      nonNegativeInteger("Player strike sequence ID", intent.sequenceId);
      closedStepIndex(intent.stepIndex);
      clonePoint("Player strike origin", intent.origin);
      cloneDirection("Player strike locked facing", intent.lockedFacing);
      break;
    case "enemy-contact-resolution":
      if (intent.sourceId !== receipt.encounter.enemyId) {
        throw new TypeError("Enemy contact intent source does not match encounter truth");
      }
      nonNegativeInteger("Enemy contact sequence ID", intent.sequenceId);
      if (!["hit", "miss", "invulnerable"].includes(intent.outcome)) {
        throw new TypeError(`Unknown enemy contact outcome: ${intent.outcome}`);
      }
      clonePoint("Enemy contact position", intent.position);
      validateHealthDelta(
        "Enemy contact intent",
        intent.healthBefore,
        intent.healthAfter,
        intent.outcome === "hit",
      );
      break;
    case "grapple-interrupt": {
      nonNegativeInteger("Combat grapple attempt ID", intent.attemptId);
      const link = receipt.grappleAttempts.find((candidate) => (
        candidate.combatAttemptId === intent.attemptId
      ));
      if (
        !link
        || link.socket.id !== intent.targetId
        || link.socket.digest !== intent.targetDigest
      ) {
        throw new TypeError("Grapple interrupt intent lacks matching immutable grapple/socket truth");
      }
      break;
    }
    case "player-zero-health-reset":
      break;
  }
  return intent;
}

function cloneCombatEvent(
  receipt: CombatEncounterReceipt,
  fixedUpdate: number,
  source: CombatEvent,
): CombatEvent {
  const kind = (source as { kind?: unknown }).kind;
  if (typeof kind !== "string" || !EVENT_KINDS.includes(kind as (typeof EVENT_KINDS)[number])) {
    throw new TypeError(`Unknown combat event kind: ${String(kind)}`);
  }
  const event = cloneJsonSafe<CombatEvent>("Combat event", source);
  validateEventBase(event, receipt.encounter, fixedUpdate);
  switch (event.kind) {
    case "encounter-aggro":
      throw new Error("Additional encounter-aggro events cannot be appended to an active receipt");
    case "enemy-phase-changed":
      validateEnemyId(receipt, event.enemyId, "Enemy phase event");
      cloneEnemyPhaseStamp(event.from, fixedUpdate, receipt.timestamps.lastUpdated);
      cloneEnemyPhaseStamp(event.to, fixedUpdate, receipt.timestamps.lastUpdated);
      break;
    case "enemy-attack-started":
      validateEnemyId(receipt, event.sourceId, "Enemy attack event");
      nonNegativeInteger("Enemy attack sequence ID", event.sequenceId);
      break;
    case "enemy-contact":
      validateEnemyId(receipt, event.sourceId, "Enemy contact event");
      nonNegativeInteger("Enemy contact sequence ID", event.sequenceId);
      if (!["hit", "miss", "invulnerable"].includes(event.outcome)) {
        throw new TypeError(`Unknown enemy contact outcome: ${event.outcome}`);
      }
      clonePoint("Enemy contact position", event.position);
      validateHealthDelta(
        "Enemy contact event",
        event.healthBefore,
        event.healthAfter,
        event.outcome === "hit",
      );
      break;
    case "player-strike-miss":
      validateEnemyId(receipt, event.targetId, "Player strike miss event");
      nonNegativeInteger("Player strike sequence ID", event.sequenceId);
      closedStepIndex(event.stepIndex);
      if (!["outside-volume", "phase-immune", "hitstun-suppressed"].includes(event.reason)) {
        throw new TypeError(`Unknown player strike miss reason: ${event.reason}`);
      }
      break;
    case "enemy-damaged":
      validateEnemyId(receipt, event.targetId, "Enemy damaged event");
      nonNegativeInteger("Player strike sequence ID", event.sequenceId);
      closedStepIndex(event.stepIndex);
      clonePoint("Enemy damaged position", event.position);
      validateHealthDelta("Enemy damaged event", event.healthBefore, event.healthAfter, true);
      break;
    case "ward-block":
      validateEnemyId(receipt, event.targetId, "Ward block event");
      nonNegativeInteger("Ward block sequence ID", event.sequenceId);
      closedStepIndex(event.stepIndex);
      break;
    case "grapple-interrupt": {
      validateEnemyId(receipt, event.enemyId, "Grapple interrupt event");
      nonNegativeInteger("Combat grapple attempt ID", event.attemptId);
      const link = receipt.grappleAttempts.find((candidate) => (
        candidate.combatAttemptId === event.attemptId
      ));
      if (
        !link
        || link.socket.id !== event.targetId
        || link.socket.digest !== event.targetDigest
      ) {
        throw new TypeError("Grapple interrupt event lacks matching immutable grapple/socket truth");
      }
      break;
    }
    case "enemy-defeated":
      validateEnemyId(receipt, event.enemyId, "Enemy defeated event");
      break;
    case "encounter-reset":
      if (!["player-zero-health", "debug"].includes(event.reason)) {
        throw new TypeError(`Unknown encounter reset reason: ${event.reason}`);
      }
      break;
    case "persistence-quarantined":
      nonEmpty("Quarantined persistence digest", event.storedDigest);
      break;
  }
  return event;
}

function validateEventBase(
  event: CombatEvent,
  encounter: CombatReceiptEncounterTruth,
  fixedUpdate: number,
): void {
  if (event.encounterId !== encounter.id || event.definitionDigest !== encounter.digest) {
    throw new TypeError("Combat event encounter identity does not match immutable receipt truth");
  }
  if (nonNegativeInteger("Combat event fixedUpdate", event.fixedUpdate) !== fixedUpdate) {
    throw new RangeError("Combat event fixedUpdate must match the receipt update");
  }
}

function validateEnemyId(
  receipt: CombatEncounterReceipt,
  enemyId: string,
  label: string,
): void {
  if (enemyId !== receipt.encounter.enemyId) {
    throw new TypeError(`${label} enemy does not match immutable encounter truth`);
  }
}

function cloneAttackEvidence(
  fixedUpdate: number,
  timestampMs: number,
  source: CombatReceiptAttackInput,
): CombatReceiptAttackEvidence {
  if (source.kind !== "player-primary" && source.kind !== "enemy-close-strike") {
    throw new TypeError(`Unknown combat attack kind: ${source.kind}`);
  }
  const stepIndex = source.stepIndex === null ? null : closedStepIndex(source.stepIndex);
  if (source.kind === "player-primary" && stepIndex === null) {
    throw new TypeError("Player primary attack evidence requires a step index");
  }
  if (source.kind === "enemy-close-strike" && stepIndex !== null) {
    throw new TypeError("Enemy close-strike evidence cannot carry a player step index");
  }
  return Object.freeze({
    fixedUpdate,
    timestampMs,
    kind: source.kind,
    sourceId: nonEmpty("Attack source ID", source.sourceId),
    targetId: nonEmpty("Attack target ID", source.targetId),
    sequenceId: nonNegativeInteger("Attack sequence ID", source.sequenceId),
    stepIndex,
    lockedFacing: cloneDirection("Attack locked facing", source.lockedFacing),
    hitVolume: source.hitVolume === null
      ? null
      : cloneDirectionalHitVolume("Attack hit volume", source.hitVolume),
  });
}

function cloneHitEvidence(
  fixedUpdate: number,
  timestampMs: number,
  source: CombatReceiptHitInput,
): CombatReceiptHitEvidence {
  if (!COMBAT_RECEIPT_HIT_RESULTS.includes(source.result)) {
    throw new TypeError(`Unknown combat hit result: ${source.result}`);
  }
  const dodgeInvulnerable = booleanValue("Hit dodgeInvulnerable", source.dodgeInvulnerable);
  if ((source.result === "invulnerable") !== dodgeInvulnerable) {
    throw new TypeError("Only an invulnerable hit result may carry dodge invulnerability truth");
  }
  validateHealthDelta(
    "Combat hit evidence",
    source.healthBefore,
    source.healthAfter,
    source.result === "damage",
  );
  return Object.freeze({
    fixedUpdate,
    timestampMs,
    sourceId: nonEmpty("Hit source ID", source.sourceId),
    targetId: nonEmpty("Hit target ID", source.targetId),
    sequenceId: nonNegativeInteger("Hit sequence ID", source.sequenceId),
    stepIndex: source.stepIndex === null ? null : closedStepIndex(source.stepIndex),
    hitVolume: cloneDirectionalHitVolume("Resolved hit volume", source.hitVolume),
    result: source.result,
    dodgeInvulnerable,
    healthBefore: health("Hit healthBefore", source.healthBefore),
    healthAfter: health("Hit healthAfter", source.healthAfter),
  });
}

function lockSocketTruth(receipt: CombatEncounterReceipt, source: CombatSocketDefinition): void {
  const socket = cloneSocket(source, receipt.encounter);
  const truth: CombatReceiptSocketTruth = Object.freeze({
    kind: "fixed-combat-socket",
    id: socket.id,
    encounterId: socket.encounterId,
    encounterDigest: socket.encounterDigest,
    enemyId: socket.enemyId,
    digest: socket.digest,
    ownerChunk: Object.freeze({ ...socket.ownerChunk }),
  });
  if (receipt.socket === null) {
    receipt.socket = truth;
    return;
  }
  if (!plainEqual(receipt.socket, truth)) {
    throw new Error("Combat socket identity/digest truth is already locked for this receipt");
  }
}

function recordGrappleAttempt(
  receipt: CombatEncounterReceipt,
  fixedUpdate: number,
  timestampMs: number,
  input: CombatReceiptGrappleAttemptInput,
): void {
  lockSocketTruth(receipt, input.socket);
  const value: CombatReceiptGrappleAttemptTruth = Object.freeze({
    fixedUpdate,
    timestampMs,
    grappleReceiptId: nonEmpty("Grapple receipt ID", input.grappleReceiptId),
    combatAttemptId: nonNegativeInteger("Combat grapple attempt ID", input.combatAttemptId),
    socket: cloneSocket(input.socket, receipt.encounter),
  });
  const prior = receipt.grappleAttempts.find((candidate) => (
    candidate.grappleReceiptId === value.grappleReceiptId
    || candidate.combatAttemptId === value.combatAttemptId
  ));
  if (prior === undefined) {
    receipt.grappleAttempts.push(value);
    return;
  }
  if (!plainEqual(prior, value)) {
    throw new Error("Grapple attempt/socket cross-reference truth is already recorded");
  }
}

function cloneSocket(
  source: CombatSocketDefinition,
  encounter: CombatReceiptEncounterTruth,
): CombatSocketDefinition {
  const socket = cloneJsonSafe<CombatSocketDefinition>("Combat socket", source);
  if (socket.kind !== "fixed-combat-socket" || socket.enabled !== true) {
    throw new TypeError("Combat socket must be an enabled fixed-combat-socket descriptor");
  }
  if (
    socket.encounterId !== encounter.id
    || socket.encounterDigest !== encounter.digest
    || socket.enemyId !== encounter.enemyId
    || socket.ownerChunk.x !== encounter.ownerChunk.x
    || socket.ownerChunk.z !== encounter.ownerChunk.z
  ) {
    throw new TypeError("Combat socket does not match immutable encounter/owner truth");
  }
  nonEmpty("Combat socket ID", socket.id);
  nonEmpty("Combat socket digest", socket.digest);
  clonePoint("Combat socket position", socket.socket);
  nonNegativeInteger("Combat socket telegraph update", socket.telegraphUpdate);
  finite("Combat socket max range", socket.maxRange);
  finite("Combat socket minimum aim dot", socket.minAimDot);
  finite("Combat socket maximum above", socket.maximumSocketAbove);
  finite("Combat socket maximum below", socket.maximumSocketBelow);
  nonNegativeInteger("Combat socket window first update", socket.windowFirstUpdate);
  nonNegativeInteger("Combat socket window last update", socket.windowLastUpdate);
  return socket;
}

function recordChunkSnapshot(
  receipt: CombatEncounterReceipt,
  stage: CombatReceiptChunkStage,
  source: CombatReceiptChunkSnapshot,
): void {
  const snapshot = cloneChunkSnapshot(source);
  const previous = receipt.chunks[stage];
  if (previous !== null && !plainEqual(previous, snapshot)) {
    throw new Error(`Combat ${stage} chunk snapshot is already recorded`);
  }
  if (stage === "aggro") {
    if (!plainEqual(receipt.chunks.aggro, snapshot)) {
      throw new Error("Combat aggro chunk snapshot is immutable");
    }
  } else if (previous === null) {
    receipt.chunks.defeat = snapshot;
  }
}

function recordResidentIntegrity(
  receipt: CombatEncounterReceipt,
  stage: CombatReceiptResidentIntegrityStage,
  source: CombatReceiptResidentIntegritySnapshot,
): void {
  const snapshot = cloneResidentIntegrity(source);
  const previous = receipt.residentIntegrity[stage];
  if (previous !== null && !plainEqual(previous, snapshot)) {
    throw new Error(`Combat ${stage} resident integrity is already recorded`);
  }
  if (stage === "aggro") {
    if (!plainEqual(receipt.residentIntegrity.aggro, snapshot)) {
      throw new Error("Combat aggro resident integrity is immutable");
    }
  } else if (previous === null) {
    receipt.residentIntegrity[stage] = snapshot;
  }
}

function cloneChunkSnapshot(source: CombatReceiptChunkSnapshot): CombatReceiptChunkSnapshot {
  const sortedUnique = (label: string, keys: readonly string[]): readonly string[] => {
    if (!Array.isArray(keys)) throw new TypeError(`${label} must be an array`);
    return Object.freeze([...new Set(keys.map((key) => nonEmpty(label, key)))].sort(compareStrings));
  };
  return Object.freeze({
    active: sortedUnique("Active chunk key", source.active),
    desired: sortedUnique("Desired chunk key", source.desired),
    resident: sortedUnique("Resident chunk key", source.resident),
  });
}

function cloneResidentIntegrity(
  source: CombatReceiptResidentIntegritySnapshot,
): CombatReceiptResidentIntegritySnapshot {
  return Object.freeze({
    revision: nonNegativeInteger("Resident evidence revision", source.revision),
    ownerChunkKey: nonEmpty("Resident evidence owner chunk key", source.ownerChunkKey),
    ownerResident: booleanValue("Resident evidence ownerResident", source.ownerResident),
    definitionDigest: nullableNonEmpty(
      "Resident evidence definition digest",
      source.definitionDigest,
    ),
    inspectedRecordCount: nonNegativeInteger("Inspected encounter record count", source.inspectedRecordCount),
    duplicateCount: nonNegativeInteger("Duplicate encounter count", source.duplicateCount),
    missingCount: nonNegativeInteger("Missing encounter count", source.missingCount),
    sourceOwnershipMismatchCount: nonNegativeInteger("Source ownership mismatch count", source.sourceOwnershipMismatchCount),
    definitionMismatchCount: nonNegativeInteger("Definition mismatch count", source.definitionMismatchCount),
    metadataDigestMismatchCount: nonNegativeInteger("Metadata digest mismatch count", source.metadataDigestMismatchCount),
    geometryDigestMismatchCount: nonNegativeInteger("Geometry digest mismatch count", source.geometryDigestMismatchCount),
    residencyMismatchCount: nonNegativeInteger("Residency mismatch count", source.residencyMismatchCount),
    transformMismatchCount: nonNegativeInteger("Transform mismatch count", source.transformMismatchCount),
  });
}

function cloneStateTransition(
  fixedUpdate: number,
  timestampMs: number,
  before: string,
  after: string,
): CombatReceiptStateDigestTransition {
  return Object.freeze({
    fixedUpdate,
    timestampMs,
    before: nonEmpty("State digest before", before),
    after: nonEmpty("State digest after", after),
  });
}

function recordStateTransition(
  receipt: CombatEncounterReceipt,
  transition: CombatReceiptStateDigestTransition,
): void {
  const prior = receipt.stateDigests.transitions.find((candidate) => (
    candidate.fixedUpdate === transition.fixedUpdate
  ));
  if (prior === undefined) {
    receipt.stateDigests.transitions.push(transition);
    return;
  }
  if (!plainEqual(prior, transition)) {
    throw new Error(`State digest transition for fixed update ${transition.fixedUpdate} is already recorded`);
  }
}

function recordReloadComparison(
  receipt: CombatEncounterReceipt,
  source: Readonly<{ beforeUnload: string; afterReload: string }>,
): void {
  const beforeUnload = nonEmpty("State digest before unload", source.beforeUnload);
  const afterReload = nonEmpty("State digest after reload", source.afterReload);
  const comparison: CombatReceiptReloadComparison = Object.freeze({
    beforeUnload,
    afterReload,
    equal: beforeUnload === afterReload,
  });
  if (receipt.stateDigests.reload === null) {
    receipt.stateDigests.reload = comparison;
  } else if (!plainEqual(receipt.stateDigests.reload, comparison)) {
    throw new Error("Combat unload/reload state comparison is already recorded");
  }
}

function recordSetOnceString<T extends object, K extends keyof T>(
  target: T,
  key: K,
  label: string,
  source: string,
): void {
  const value = nonEmpty(label, source);
  const previous = target[key];
  if (previous === null) {
    target[key] = value as T[K];
  } else if (previous !== value) {
    throw new Error(`${label} is already recorded`);
  }
}

function createTimingEvidenceRecord(): Record<CombatReceiptTimingName, CombatReceiptTimingEvidence> {
  return {
    targetQuery: createTimingEvidence("targetQuery"),
    grappleUpdate: createTimingEvidence("grappleUpdate"),
    actionUpdate: createTimingEvidence("actionUpdate"),
    encounterUpdate: createTimingEvidence("encounterUpdate"),
    renderSubmit: createTimingEvidence("renderSubmit"),
    workerBuild: createTimingEvidence("workerBuild"),
    mainThreadCommit: createTimingEvidence("mainThreadCommit"),
    collision: createTimingEvidence("collision"),
  };
}

function createTimingEvidence(name: CombatReceiptTimingName): CombatReceiptTimingEvidence {
  return {
    thresholdMs: TIMING_THRESHOLDS[name],
    samples: [],
    sampleCount: 0,
    last: 0,
    mean: 0,
    p50: 0,
    p95: 0,
    p99: 0,
    max: 0,
    overThresholdCount: TIMING_THRESHOLDS[name] === null ? null : 0,
  };
}

function recordTimingSample(
  receipt: CombatEncounterReceipt,
  fixedUpdate: number,
  timestampMs: number,
  source: CombatReceiptTimingSampleInput,
): void {
  if (!COMBAT_RECEIPT_TIMING_NAMES.includes(source.name)) {
    throw new TypeError(`Unknown combat timing name: ${source.name}`);
  }
  const sample: CombatReceiptTimingSample = Object.freeze({
    name: source.name,
    milliseconds: nonNegativeFinite("Combat timing milliseconds", source.milliseconds),
    fixedUpdate,
    timestampMs,
  });
  const evidence = receipt.timings[source.name];
  evidence.samples.push(sample);
  const summary = summarizeNumbers(evidence.samples.map((entry) => entry.milliseconds));
  evidence.sampleCount = evidence.samples.length;
  evidence.last = sample.milliseconds;
  evidence.mean = summary.mean;
  evidence.p50 = summary.p50;
  evidence.p95 = summary.p95;
  evidence.p99 = summary.p99;
  evidence.max = summary.max;
  evidence.overThresholdCount = evidence.thresholdMs === null
    ? null
    : evidence.samples.filter((entry) => entry.milliseconds > (evidence.thresholdMs as number)).length;
}

function cloneResourceSample(
  fixedUpdate: number,
  timestampMs: number,
  source: CombatReceiptResourceSampleInput,
): CombatReceiptResourceSample {
  return Object.freeze({
    fixedUpdate,
    timestampMs,
    frame: Object.freeze({
      fps: nonNegativeFinite("Resource FPS", source.frame.fps),
      p95Ms: nonNegativeFinite("Resource frame p95", source.frame.p95Ms),
      framesOver25Ms: nonNegativeInteger("Resource frames over 25ms", source.frame.framesOver25Ms),
    }),
    renderer: Object.freeze({
      calls: nonNegativeInteger("Renderer calls", source.renderer.calls),
      triangles: nonNegativeInteger("Renderer triangles", source.renderer.triangles),
      geometries: nonNegativeInteger("Renderer geometries", source.renderer.geometries),
      textures: nonNegativeInteger("Renderer textures", source.renderer.textures),
    }),
    scene: Object.freeze({
      objects: nonNegativeInteger("Scene objects", source.scene.objects),
      visibleInstances: nonNegativeInteger("Visible instances", source.scene.visibleInstances),
      liveMaterials: nonNegativeInteger("Live materials", source.scene.liveMaterials),
    }),
    chunks: Object.freeze({
      active: nonNegativeInteger("Active chunk count", source.chunks.active),
      desired: nonNegativeInteger("Desired chunk count", source.chunks.desired),
      resident: nonNegativeInteger("Resident chunk count", source.chunks.resident),
    }),
    collision: Object.freeze({
      queries: nonNegativeInteger("Collision queries", source.collision.queries),
      corrections: nonNegativeInteger("Collision corrections", source.collision.corrections),
      milliseconds: nonNegativeFinite("Collision milliseconds", source.collision.milliseconds),
    }),
  });
}

function cloneIssueStamp(
  fixedUpdate: number,
  timestampMs: number,
  message: string,
): CombatReceiptIssueStamp {
  return Object.freeze({
    fixedUpdate,
    timestampMs,
    message: nonEmpty("Combat evidence message", message),
  });
}

function cloneDirectionalHitVolume(
  label: string,
  source: DirectionalHitVolume,
): DirectionalHitVolume {
  return Object.freeze({
    origin: clonePoint(`${label} origin`, source.origin),
    facing: cloneDirection(`${label} facing`, source.facing),
    forwardReach: nonNegativeFinite(`${label} forwardReach`, source.forwardReach),
    halfWidth: nonNegativeFinite(`${label} halfWidth`, source.halfWidth),
    minY: finite(`${label} minY`, source.minY),
    maxY: finite(`${label} maxY`, source.maxY),
  });
}

function clonePoint(
  label: string,
  source: Readonly<{ x: number; y: number; z: number }>,
): Readonly<{ x: number; y: number; z: number }> {
  return Object.freeze({
    x: finite(`${label}.x`, source.x),
    y: finite(`${label}.y`, source.y),
    z: finite(`${label}.z`, source.z),
  });
}

function cloneDirection(
  label: string,
  source: Readonly<{ x: number; z: number }>,
): Readonly<{ x: number; z: number }> {
  const x = finite(`${label}.x`, source.x);
  const z = finite(`${label}.z`, source.z);
  if (Math.hypot(x, z) <= 1e-9) throw new RangeError(`${label} must be non-zero`);
  return Object.freeze({ x, z });
}

function validateHealthDelta(
  label: string,
  beforeValue: number,
  afterValue: number,
  damaged: boolean,
): void {
  const before = health(`${label} healthBefore`, beforeValue);
  const after = health(`${label} healthAfter`, afterValue);
  const expected = damaged ? Math.max(0, before - 1) : before;
  if (after !== expected) {
    throw new RangeError(`${label} carries an invalid health delta ${before} -> ${after}`);
  }
}

function health(label: string, value: number): number {
  const result = nonNegativeInteger(label, value);
  if (result > 3) throw new RangeError(`${label} must be at most three`);
  return result;
}

function closedStepIndex(value: number): 1 | 2 {
  if (value !== 1 && value !== 2) throw new RangeError(`Combat step index must be 1 or 2, received ${value}`);
  return value;
}

function closedInputSource(value: CombatReceiptInputSource): CombatReceiptInputSource {
  if (value !== "keyboard" && value !== "gamepad") {
    throw new TypeError(`Unknown production combat input source: ${value}`);
  }
  return value;
}

function closedOutcomeKind(value: CombatReceiptOutcomeKind): CombatReceiptOutcomeKind {
  if (value !== "defeated" && value !== "reset" && value !== "aborted") {
    throw new TypeError(`Unknown combat receipt outcome: ${value}`);
  }
  return value;
}

function summarizePrehistory(
  aggroAtMs: number,
  frames: readonly RenderFrameRecord[],
): CombatReceiptPrehistory {
  const first = frames[0];
  const coveredMs = first ? Math.max(0, aggroAtMs - first.timestampMs) : 0;
  const complete = coveredMs >= COMBAT_RECEIPT_PREHISTORY_MS;
  return Object.freeze({
    status: complete ? "complete" : "startup-shortfall",
    reason: complete
      ? "A retained rendered frame at or before aggro minus 250 ms anchors the literal prehistory."
      : "Fewer than 250 ms of rendered-frame history existed before aggro; samples are not extrapolated.",
    requestedMs: COMBAT_RECEIPT_PREHISTORY_MS,
    aggroAtMs,
    windowStartedAtMs: first?.timestampMs ?? null,
    coveredMs,
    frameCount: frames.length,
  });
}

function createFrameWindow(
  aggroAtMs: number,
  prehistory: readonly RenderFrameRecord[],
): CombatReceiptFrameWindow {
  return {
    status: "tracking",
    reason: "Collecting real rendered-frame intervals from pre-aggro through the settled resident-stable tail.",
    aggroAtMs,
    completedAtMs: null,
    preAggroDurationMs: prehistory[0] ? aggroAtMs - prehistory[0].timestampMs : 0,
    postAggroDurationMs: 0,
    totalWindowDurationMs: 0,
    frameSampleCount: prehistory.length,
    intervalSampleCount: 0,
    samples: prehistory.map((frame, index) => ({
      ...toFrameSample(frame, "pre-aggro", null),
      intervalMs: index === 0 ? null : frame.intervalMs,
    })),
    intervalMs: { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 },
    framesOver16_7Ms: 0,
    framesOver20Ms: 0,
    framesOver25Ms: 0,
    framesOver33Ms: 0,
    framesOver50Ms: 0,
  };
}

function toFrameSample(
  frame: RenderFrameRecord,
  phase: CombatReceiptFrameSample["phase"],
  settledResidentStable: boolean | null,
): CombatReceiptFrameSample {
  return Object.freeze({ ...frame, phase, settledResidentStable });
}

function refreshFrameWindow(receipt: CombatEncounterReceipt): void {
  const evidence = receipt.frameWindow;
  const first = evidence.samples[0];
  const last = evidence.samples.at(-1);
  const intervals = evidence.samples.flatMap((sample) => (
    sample.intervalMs === null ? [] : [sample.intervalMs]
  ));
  evidence.status = receipt.status;
  evidence.reason = receipt.status === "completed"
    ? "Finalized on exactly the 30th contiguous settled, resident-stable rendered frame."
    : receipt.status === "settling"
      ? "Encounter outcome is closed; awaiting 30 contiguous settled, resident-stable rendered frames."
      : "Collecting real rendered-frame intervals from pre-aggro through the settled resident-stable tail.";
  evidence.preAggroDurationMs = first ? Math.max(0, evidence.aggroAtMs - first.timestampMs) : 0;
  evidence.postAggroDurationMs = last ? Math.max(0, last.timestampMs - evidence.aggroAtMs) : 0;
  evidence.totalWindowDurationMs = first && last ? Math.max(0, last.timestampMs - first.timestampMs) : 0;
  evidence.frameSampleCount = evidence.samples.length;
  evidence.intervalSampleCount = intervals.length;
  evidence.intervalMs = summarizeNumbers(intervals);
  evidence.framesOver16_7Ms = intervals.filter((interval) => interval > 16.7).length;
  evidence.framesOver20Ms = intervals.filter((interval) => interval > 20).length;
  evidence.framesOver25Ms = intervals.filter((interval) => interval > 25).length;
  evidence.framesOver33Ms = intervals.filter((interval) => interval > 33).length;
  evidence.framesOver50Ms = intervals.filter((interval) => interval > 50).length;
}

function summarizeNumbers(values: readonly number[]): CombatReceiptFrameWindow["intervalMs"] {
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

function assertFixedUpdateProgress(receipt: CombatEncounterReceipt, value: number): number {
  const fixedUpdate = nonNegativeInteger("Encounter fixedUpdate", value);
  if (fixedUpdate < receipt.fixedUpdates.lastUpdated) {
    throw new RangeError(
      `Encounter fixedUpdate regressed from ${receipt.fixedUpdates.lastUpdated} to ${fixedUpdate}`,
    );
  }
  return fixedUpdate;
}

function assertTimestampProgress(receipt: CombatEncounterReceipt, value: number): number {
  const timestampMs = finite("Encounter timestampMs", value);
  if (timestampMs < receipt.timestamps.lastUpdated) {
    throw new RangeError(
      `Encounter timestamp regressed from ${receipt.timestamps.lastUpdated} to ${timestampMs}`,
    );
  }
  return timestampMs;
}

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite, received ${value}`);
  return Object.is(value, -0) ? 0 : value;
}

function nonNegativeFinite(label: string, value: number): number {
  const result = finite(label, value);
  if (result < 0) throw new RangeError(`${label} must be nonnegative, received ${value}`);
  return result;
}

function integer(label: string, value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${label} must be a safe integer, received ${value}`);
  return value;
}

function nonNegativeInteger(label: string, value: number): number {
  const result = integer(label, value);
  if (result < 0) throw new RangeError(`${label} must be nonnegative, received ${value}`);
  return result;
}

function nonEmpty(label: string, value: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a nonempty string`);
  }
  return value;
}

function nullableNonEmpty(label: string, value: string | null): string | null {
  return value === null ? null : nonEmpty(label, value);
}

function booleanValue(label: string, value: boolean): boolean {
  if (typeof value !== "boolean") throw new TypeError(`${label} must be a boolean`);
  return value;
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function plainEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left)
      && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => plainEqual(value, right[index]));
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord).sort(compareStrings);
  const rightKeys = Object.keys(rightRecord).sort(compareStrings);
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key, index) => (
      key === rightKeys[index] && plainEqual(leftRecord[key], rightRecord[key])
    ));
}

function mutableCopy<T>(source: T): T {
  return JSON.parse(JSON.stringify(source)) as T;
}

function cloneJsonSafe<T>(label: string, source: T): T {
  const seen = new Set<object>();
  const visit = (value: unknown, path: string): unknown => {
    if (value === null || typeof value === "string" || typeof value === "boolean") return value;
    if (typeof value === "number") return finite(path, value);
    if (typeof value !== "object") {
      throw new TypeError(`${path} is not JSON-safe`);
    }
    if (seen.has(value)) throw new TypeError(`${path} contains a circular reference`);
    seen.add(value);
    try {
      if (Array.isArray(value)) {
        const clone = value.map((entry, index) => {
          if (!(index in value)) throw new TypeError(`${path} contains a sparse array slot`);
          return visit(entry, `${path}[${index}]`);
        });
        return Object.freeze(clone);
      }
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new TypeError(`${path} must be a plain JSON object`);
      }
      if (Object.getOwnPropertySymbols(value).length > 0) {
        throw new TypeError(`${path} contains symbol keys`);
      }
      const clone: Record<string, unknown> = {};
      for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
        if (!descriptor.enumerable) continue;
        if (!("value" in descriptor)) throw new TypeError(`${path}.${key} cannot be an accessor`);
        clone[key] = visit(descriptor.value, `${path}.${key}`);
      }
      return Object.freeze(clone);
    } finally {
      seen.delete(value);
    }
  };
  return visit(source, label) as T;
}
