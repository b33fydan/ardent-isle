import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Uint32BufferAttribute,
  type Material,
} from 'three';

import {
  CHUNK_SIZE,
  LANDMARKS,
  chunkDistance,
  chunkKey,
  isChunkInWorld,
  landmarkBaseY,
  worldToChunk,
  type ArchiveFirstNightDefinition,
  type ChunkCoord,
  type GrappleAnchorDefinition,
  type WorldSeed,
} from '../world/index.ts';
import type { ChunkBuildPayload } from './chunk.worker.ts';
import type { GroundedEncounterDefinition } from '../combat/types.ts';

interface WorkerSlot {
  readonly worker: Worker;
  busy: boolean;
  key: string | null;
}

export interface WorldViewStats {
  centerChunk: ChunkCoord;
  activeChunks: number;
  desiredChunks: number;
  residentChunks: number;
  queuedChunks: number;
  buildingChunks: number;
  completedChunks: number;
  missingVisibleChunks: number;
  loadCount: number;
  unloadCount: number;
  lastWorkerBuildMs: number;
  maxWorkerBuildMs: number;
  lastCommitMs: number;
  maxCommitMs: number;
  desiredKeys: string[];
  residentKeys: string[];
  digestCount: number;
  retiringChunks: 0;
  retiringStatus: 'synchronous-disposal';
  pooledChunks: null;
  pooledStatus: 'not-used';
}

export interface WorldViewRuntimeTimingSample {
  readonly sequence: number;
  readonly name: 'workerBuild' | 'mainThreadCommit';
  readonly key: string;
  readonly milliseconds: number;
}

/** Plain evidence copied from a live committed resident mesh. */
export interface ResidentGrappleAnchorEvidence {
  readonly sourceChunkKey: string;
  readonly meshChunkKey: string | null;
  readonly geometryChunkKey: string | null;
  readonly geometryDigest: string | null;
  readonly registeredGeometryDigest: string | null;
  readonly meshOrigin: Readonly<{ x: number; y: number; z: number }>;
  readonly definition: GrappleAnchorDefinition;
  readonly socketChunkKey: string;
  readonly landingChunkKey: string;
  readonly socketResident: boolean;
  readonly landingResident: boolean;
}

/** Plain, defensive evidence copied from live committed encounter metadata. */
export interface ResidentEncounterEvidence {
  readonly sourceChunkKey: string;
  readonly meshChunkKey: string | null;
  readonly geometryChunkKey: string | null;
  readonly geometryDigest: string | null;
  readonly registeredGeometryDigest: string | null;
  readonly meshOrigin: Readonly<{ x: number; y: number; z: number }>;
  readonly metadataDigest: string | null;
  readonly definition: GroundedEncounterDefinition;
}

/** Plain, defensive evidence copied from live committed Slice 3A metadata. */
export interface ResidentArchiveFirstNightEvidence {
  readonly sourceChunkKey: string;
  readonly meshChunkKey: string | null;
  readonly geometryChunkKey: string | null;
  readonly geometryDigest: string | null;
  readonly registeredGeometryDigest: string | null;
  readonly meshOrigin: Readonly<{ x: number; y: number; z: number }>;
  readonly metadataDigest: string | null;
  readonly definition: ArchiveFirstNightDefinition;
}

export interface TransitionPlayerState {
  worldX: number;
  worldY: number;
  worldZ: number;
  chunkX: number;
  chunkZ: number;
}

export interface TransitionWorldSnapshot {
  player: TransitionPlayerState;
  desiredKeys: string[];
  residentKeys: string[];
}

export interface TransitionTargetSnapshot {
  desiredKeys: string[];
  residentKeysAtBinding: string[];
  addedKeys: string[];
  removedKeys: string[];
  retainedKeys: string[];
}

export interface TransitionTimingSample {
  key: string;
  milliseconds: number;
  provenance: 'inherited-completed-before-binding' | 'inherited-inflight' | 'started-during-receipt' | 'committed-during-receipt';
  builtBeforeBinding: boolean;
}

export interface TransitionTimingEvidence {
  status: 'pending' | 'exact-samples' | 'not-observed';
  reason: string;
  samples: TransitionTimingSample[];
  sampleCount: number;
  totalMs: number;
  maxMs: number;
}

export interface TransitionDigestComparison {
  key: string;
  before: string | null;
  after: string | null;
  revisit: boolean;
  equal: boolean | null;
  status: 'new' | 'verified' | 'mismatch' | 'missing';
}

export interface TransitionDigestEvidence {
  status: 'pending' | 'runtime-registry';
  comparisons: TransitionDigestComparison[];
  revisitCount: number;
  revisitEqualityCount: number;
  equalityCount: number;
  mismatchCount: number;
  missingCount: number;
}

export interface TransitionLandmarkEvidence {
  status: 'pending' | 'live-resident-owned-metadata';
  reason: string;
  ids: string[];
  duplicateIds: string[];
  duplicateCount: number;
  transformScope: 'live-resident-owned-landmark-metadata';
  inspectedResidentChunks: number;
  metadataRecordCount: number;
  transformMismatches: string[];
  transformMismatchCount: number;
}

export interface TransitionFrameSample {
  renderedFrame: number;
  timestampMs: number;
  intervalMs: number | null;
  phase: 'pre-crossing' | 'post-crossing';
  centerChunk: string;
  missingDesiredChunks: number;
  missingVisibleChunks: number;
}

export interface TransitionFrameWindowEvidence {
  status: 'tracking' | 'completed' | 'superseded' | 'cancelled';
  reason: string;
  crossingAtMs: number;
  completedAtMs: number | null;
  preCrossingDurationMs: number;
  postCrossingDurationMs: number;
  crossingToCompletionMs: number | null;
  totalWindowDurationMs: number;
  frameSampleCount: number;
  sampleCount: number;
  samples: TransitionFrameSample[];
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

export interface TransitionPrehistoryEvidence {
  status: 'complete' | 'startup-shortfall';
  reason: string;
  requestedMs: 250;
  crossingAtMs: number;
  windowStartedAtMs: number | null;
  coveredMs: number;
  frameCount: number;
  missingDesiredFrames: number;
  missingVisibleFrames: number;
  maxMissingDesiredChunks: number;
  maxMissingVisibleChunks: number;
}

export interface ChunkTransitionReceipt {
  id: string;
  status: 'tracking' | 'completed' | 'superseded' | 'cancelled';
  classification: 'production-player-crossing';
  fromChunk: string;
  toChunk: string;
  startedAtRenderedFrame: number;
  completedAtRenderedFrame: number | null;
  supersededBy: string | null;
  cancelledReason: 'debug-teleport' | null;
  prehistory: TransitionPrehistoryEvidence;
  frameWindow: TransitionFrameWindowEvidence;
  crossingPlayerAfter: TransitionPlayerState;
  before: TransitionWorldSnapshot;
  target: TransitionTargetSnapshot | null;
  after: TransitionWorldSnapshot | null;
  renderedFrames: number;
  stableFrames: number;
  requiredStableFrames: 30;
  missing: {
    desiredFrames: number;
    visibleFrames: number;
    maxDesiredChunks: number;
    maxVisibleChunks: number;
  };
  workerBuild: TransitionTimingEvidence;
  mainThreadCommit: TransitionTimingEvidence;
  digests: TransitionDigestEvidence;
  landmarks: TransitionLandmarkEvidence;
  issues: string[];
}

export interface ChunkTransitionLedger {
  status: 'runtime-owned';
  detail: string;
  requiredStableFrames: 30;
  renderedFrames: number;
  receiptCount: number;
  completedCount: number;
  supersededCount: number;
  cancelledCount: number;
  activeReceiptId: string | null;
  receipts: ChunkTransitionReceipt[];
}

const VISIBLE_RADIUS = 2;
const RESIDENT_RADIUS = 3;
const WORKER_COUNT = 2;
const REQUIRED_STABLE_RENDERED_FRAMES = 30 as const;
const PRE_TRANSITION_WINDOW_MS = 250 as const;
const RENDER_HISTORY_MS = 1_000;

interface RenderFrameEvidence {
  renderedFrame: number;
  timestampMs: number;
  intervalMs: number | null;
  centerChunk: string;
  missingDesiredChunks: number;
  missingVisibleChunks: number;
}

export class WorldView extends Group {
  readonly continuityFailures: string[] = [];

  private readonly seed: WorldSeed;
  private readonly material: Material;
  private readonly residents = new Map<string, Mesh>();
  private readonly prewarmGeometry = new BufferGeometry();
  private readonly prewarmMesh: Mesh;
  private readonly prewarmQueue: string[] = [];
  private readonly queuedPrewarmKeys = new Set<string>();
  private readonly desiredResident = new Map<string, ChunkCoord>();
  private readonly desiredVisible = new Set<string>();
  private readonly queuedKeys = new Set<string>();
  private readonly queue: ChunkCoord[] = [];
  private readonly completed: ChunkBuildPayload[] = [];
  private readonly workers: WorkerSlot[] = [];
  private readonly knownDigests = new Map<string, string>();
  private centerChunk: ChunkCoord = { x: Number.NaN, z: Number.NaN };
  private requestId = 0;
  private loadCount = 0;
  private unloadCount = 0;
  private lastWorkerBuildMs = 0;
  private maxWorkerBuildMs = 0;
  private lastCommitMs = 0;
  private maxCommitMs = 0;
  private prewarmingKey: string | null = null;
  private prewarmSuspended = false;
  private prewarmDrawRange: Readonly<{ start: number; count: number }> | null = null;
  private renderedFrameCount = 0;
  private transitionSequence = 0;
  private activeTransition: ChunkTransitionReceipt | null = null;
  private readonly transitionReceipts: ChunkTransitionReceipt[] = [];
  private readonly transitionDigestBaselines = new Map<string, Map<string, string>>();
  private readonly transitionContinuityBaselines = new Map<string, number>();
  private readonly renderHistory: RenderFrameEvidence[] = [];
  private lastRenderedAtMs: number | null = null;
  private readonly buildProvenance = new Map<string, {
    receiptId: string | null;
    provenance: 'inherited-inflight' | 'started-during-receipt';
  }>();
  private grappleEvidenceRevision = 0;
  private encounterEvidenceRevision = 0;
  private archiveFirstNightEvidenceRevision = 0;
  private runtimeTimingSequence = 0;
  private readonly runtimeTimingSamples: WorldViewRuntimeTimingSample[] = [];

  constructor(seed: WorldSeed, material: Material) {
    super();
    this.seed = seed;
    this.material = material;
    this.name = 'Ardent/StreamedWorld';

    // Three.js uploads BufferAttributes on first render, not when a geometry is
    // constructed. Reuse one zero-area mesh to submit one resident-ring chunk
    // per frame before that chunk becomes visible. The proxy shares both the
    // real geometry and the palette material, never writes a pixel, and stays
    // outside the residents map so the 25-chunk active contract is unchanged.
    this.prewarmMesh = new Mesh(this.prewarmGeometry, this.material);
    this.prewarmMesh.name = 'Ardent/ChunkPrewarm';
    this.prewarmMesh.visible = false;
    this.prewarmMesh.frustumCulled = false;
    this.prewarmMesh.scale.setScalar(0);
    this.prewarmMesh.onAfterRender = () => this.finishPrewarm();
    this.add(this.prewarmMesh);

    for (let index = 0; index < WORKER_COUNT; index += 1) {
      const worker = new Worker(new URL('./chunk.worker.ts', import.meta.url), { type: 'module' });
      const slot: WorkerSlot = { worker, busy: false, key: null };
      worker.onmessage = (event: MessageEvent<ChunkBuildPayload>) => this.handleWorkerResult(slot, event.data);
      worker.onerror = (event) => {
        const key = slot.key ?? 'unknown';
        this.continuityFailures.push(`worker:${key}:${event.message}`);
        this.buildProvenance.delete(key);
        slot.busy = false;
        slot.key = null;
      };
      this.workers.push(slot);
    }
  }

  update(worldX: number, worldZ: number): void {
    const nextCenter = worldToChunk(Math.floor(worldX), Math.floor(worldZ));
    if (nextCenter.x !== this.centerChunk.x || nextCenter.z !== this.centerChunk.z) {
      this.centerChunk = nextCenter;
      this.refreshTargets();
      if (this.activeTransition) this.captureTransitionTargetIfCentered(this.activeTransition);
    }
    this.commitOne();
    this.schedulePrewarm();
    this.dispatchWorkers();
  }

  get readyForPlay(): boolean {
    return this.getMissingVisibleCount() === 0 && this.desiredVisible.size > 0;
  }

  /**
   * Presentation transients get first claim on the frame budget. Suspending an
   * in-flight upload restores and requeues its resident geometry so prewarming
   * resumes, in the same order, once the transient has retired.
   */
  setPrewarmSuspended(suspended: boolean): void {
    if (this.prewarmSuspended === suspended) return;
    this.prewarmSuspended = suspended;
    if (!suspended || this.prewarmingKey === null) return;
    const interruptedKey = this.prewarmingKey;
    this.cancelPrewarm();
    this.enqueuePrewarm(interruptedKey);
  }

  getActiveKeys(): string[] {
    return [...this.residents.entries()]
      .filter(([, mesh]) => mesh.visible)
      .map(([key]) => key)
      .sort();
  }

  getQueuedKeys(): string[] {
    return [
      ...this.queue.map(chunkKey),
      ...this.workers.flatMap((slot) => slot.key ? [slot.key] : []),
      ...this.completed.map((payload) => payload.key),
    ].sort();
  }

  /** Plain resident facts only; callers never receive scene objects. */
  getResidentGrappleAnchors(): GrappleAnchorDefinition[] {
    return this.getResidentGrappleAnchorEvidence().map((record) => record.definition);
  }

  /** Monotonic invalidation token for live resident anchor evidence. */
  getGrappleEvidenceRevision(): number {
    return this.grappleEvidenceRevision;
  }

  /**
   * Scene objects never escape this method. Each record preserves which live
   * resident mesh supplied it and independently resolves socket/landing
   * residency so callers can reject synthetic or stale ownership claims.
   */
  getResidentGrappleAnchorEvidence(): ResidentGrappleAnchorEvidence[] {
    const residentKeys = new Set(this.residents.keys());
    const records: ResidentGrappleAnchorEvidence[] = [];
    for (const [sourceChunkKey, mesh] of this.residents) {
      const anchors = mesh.userData.ownedGrappleAnchors;
      if (!Array.isArray(anchors)) continue;
      for (const source of anchors as GrappleAnchorDefinition[]) {
        const definition = structuredClone(source);
        const socketChunkKey = chunkKey(worldToChunk(
          Math.floor(definition.socket.x),
          Math.floor(definition.socket.z),
        ));
        const landingChunkKey = chunkKey(worldToChunk(
          Math.floor(definition.landing.x),
          Math.floor(definition.landing.z),
        ));
        records.push(Object.freeze({
          sourceChunkKey,
          meshChunkKey: typeof mesh.userData.chunkKey === 'string'
            ? mesh.userData.chunkKey
            : null,
          geometryChunkKey: typeof mesh.geometry.userData.chunkKey === 'string'
            ? mesh.geometry.userData.chunkKey
            : null,
          geometryDigest: typeof mesh.geometry.userData.digest === 'string'
            ? mesh.geometry.userData.digest
            : null,
          registeredGeometryDigest: this.knownDigests.get(sourceChunkKey) ?? null,
          meshOrigin: Object.freeze({
            x: mesh.position.x,
            y: mesh.position.y,
            z: mesh.position.z,
          }),
          definition,
          socketChunkKey,
          landingChunkKey,
          socketResident: residentKeys.has(socketChunkKey),
          landingResident: residentKeys.has(landingChunkKey),
        }));
      }
    }
    return records.sort((left, right) => (
      left.definition.id.localeCompare(right.definition.id)
      || left.sourceChunkKey.localeCompare(right.sourceChunkKey)
    ));
  }

  /** Plain resident definitions only; callers never receive scene objects. */
  getResidentEncounters(): GroundedEncounterDefinition[] {
    return this.getResidentEncounterEvidence().map((record) => record.definition);
  }

  /** Monotonic invalidation token for live resident encounter evidence. */
  getEncounterEvidenceRevision(): number {
    return this.encounterEvidenceRevision;
  }

  /**
   * Preserve each independently inspectable ownership layer. Duplicate or
   * tampered records remain visible to integrity consumers rather than being
   * repaired, retargeted, or deduplicated here.
   */
  getResidentEncounterEvidence(): ResidentEncounterEvidence[] {
    const records: ResidentEncounterEvidence[] = [];
    for (const [sourceChunkKey, mesh] of this.residents) {
      const encounters = mesh.userData.ownedEncounterDefinitions;
      if (!Array.isArray(encounters)) continue;
      for (const source of encounters as ChunkBuildPayload['ownedEncounterDefinitions']) {
        const definition = freezePlainCopy(source.definition);
        records.push(Object.freeze({
          sourceChunkKey,
          meshChunkKey: typeof mesh.userData.chunkKey === 'string'
            ? mesh.userData.chunkKey
            : null,
          geometryChunkKey: typeof mesh.geometry.userData.chunkKey === 'string'
            ? mesh.geometry.userData.chunkKey
            : null,
          geometryDigest: typeof mesh.geometry.userData.digest === 'string'
            ? mesh.geometry.userData.digest
            : null,
          registeredGeometryDigest: this.knownDigests.get(sourceChunkKey) ?? null,
          meshOrigin: Object.freeze({
            x: mesh.position.x,
            y: mesh.position.y,
            z: mesh.position.z,
          }),
          metadataDigest: typeof source.metadataDigest === 'string'
            ? source.metadataDigest
            : null,
          definition,
        }));
      }
    }
    return records.sort((left, right) => (
      left.definition.id.localeCompare(right.definition.id)
      || left.sourceChunkKey.localeCompare(right.sourceChunkKey)
    ));
  }

  /** Monotonic invalidation token for Ward Ember / Threshold / First Night facts. */
  getArchiveFirstNightEvidenceRevision(): number {
    return this.archiveFirstNightEvidenceRevision;
  }

  /**
   * Preserves each redundant Slice 3A ownership layer without repairing,
   * deduplicating, or selecting a definition by load order.
   */
  getResidentArchiveFirstNightEvidence(): ResidentArchiveFirstNightEvidence[] {
    const records: ResidentArchiveFirstNightEvidence[] = [];
    for (const [sourceChunkKey, mesh] of this.residents) {
      const definitions = mesh.userData.ownedArchiveFirstNightDefinitions;
      if (!Array.isArray(definitions)) continue;
      for (const source of definitions as ChunkBuildPayload['ownedArchiveFirstNightDefinitions']) {
        const definition = freezePlainCopy(source.definition);
        records.push(Object.freeze({
          sourceChunkKey,
          meshChunkKey: typeof mesh.userData.chunkKey === 'string'
            ? mesh.userData.chunkKey
            : null,
          geometryChunkKey: typeof mesh.geometry.userData.chunkKey === 'string'
            ? mesh.geometry.userData.chunkKey
            : null,
          geometryDigest: typeof mesh.geometry.userData.digest === 'string'
            ? mesh.geometry.userData.digest
            : null,
          registeredGeometryDigest: this.knownDigests.get(sourceChunkKey) ?? null,
          meshOrigin: Object.freeze({
            x: mesh.position.x,
            y: mesh.position.y,
            z: mesh.position.z,
          }),
          metadataDigest: typeof source.metadataDigest === 'string'
            ? source.metadataDigest
            : null,
          definition,
        }));
      }
    }
    return records.sort((left, right) => (
      left.definition.id.localeCompare(right.definition.id)
      || left.sourceChunkKey.localeCompare(right.sourceChunkKey)
    ));
  }

  getStats(): WorldViewStats {
    const queuedChunks = this.getQueuedKeys().length;
    return {
      centerChunk: { ...this.centerChunk },
      activeChunks: this.getActiveKeys().length,
      desiredChunks: this.desiredResident.size,
      residentChunks: this.residents.size,
      queuedChunks,
      buildingChunks: this.workers.filter((worker) => worker.busy).length,
      completedChunks: this.completed.length,
      missingVisibleChunks: this.getMissingVisibleCount(),
      loadCount: this.loadCount,
      unloadCount: this.unloadCount,
      lastWorkerBuildMs: this.lastWorkerBuildMs,
      maxWorkerBuildMs: this.maxWorkerBuildMs,
      lastCommitMs: this.lastCommitMs,
      maxCommitMs: this.maxCommitMs,
      desiredKeys: [...this.desiredResident.keys()].sort(),
      residentKeys: [...this.residents.keys()].sort(),
      digestCount: this.knownDigests.size,
      retiringChunks: 0,
      retiringStatus: 'synchronous-disposal',
      pooledChunks: null,
      pooledStatus: 'not-used',
    };
  }

  /**
   * Returns each newly observed worker/commit measurement exactly once. The
   * values originate at their real measurement sites and are never inferred
   * from the sticky last/max diagnostic fields in getStats().
   */
  consumeRuntimeTimingSamples(): WorldViewRuntimeTimingSample[] {
    return this.runtimeTimingSamples.splice(0);
  }

  beginChunkTransition(
    fromChunk: string,
    toChunk: string,
    playerBefore: TransitionPlayerState,
    playerAfter: TransitionPlayerState,
    crossingAtMs: number,
  ): void {
    this.transitionSequence += 1;
    const id = `transition-${this.transitionSequence}`;
    if (this.activeTransition) this.supersedeActiveTransition(id, playerBefore);
    const prehistoryFrames = this.selectPrehistoryFrames(crossingAtMs);
    const prehistory = this.summarizePrehistory(crossingAtMs, prehistoryFrames);

    const receipt: ChunkTransitionReceipt = {
      id,
      status: 'tracking',
      classification: 'production-player-crossing',
      fromChunk,
      toChunk,
      startedAtRenderedFrame: this.renderedFrameCount,
      completedAtRenderedFrame: null,
      supersededBy: null,
      cancelledReason: null,
      prehistory,
      frameWindow: createFrameWindow(crossingAtMs, prehistoryFrames),
      crossingPlayerAfter: clonePlayer(playerAfter),
      before: this.captureWorldSnapshot(playerBefore),
      target: null,
      after: null,
      renderedFrames: 0,
      stableFrames: 0,
      requiredStableFrames: REQUIRED_STABLE_RENDERED_FRAMES,
      missing: {
        desiredFrames: prehistory.missingDesiredFrames,
        visibleFrames: prehistory.missingVisibleFrames,
        maxDesiredChunks: prehistory.maxMissingDesiredChunks,
        maxVisibleChunks: prehistory.maxMissingVisibleChunks,
      },
      workerBuild: createTimingEvidence(
        'Exact samples are read from worker payload buildMs values for target-ring chunks completed during this receipt.',
      ),
      mainThreadCommit: createTimingEvidence(
        'Exact samples surround the synchronous BufferGeometry and Mesh commit for target-ring chunks during this receipt.',
      ),
      digests: createDigestEvidence(),
      landmarks: createPendingLandmarkEvidence(),
      issues: [],
    };
    this.transitionReceipts.push(receipt);
    this.transitionDigestBaselines.set(id, new Map(this.knownDigests));
    this.transitionContinuityBaselines.set(id, this.continuityFailures.length);
    this.activeTransition = receipt;
    this.captureTransitionTargetIfCentered(receipt);
  }

  /** Called once immediately after a production render submission. */
  noteRenderedFrame(player: TransitionPlayerState, timestampMs: number): void {
    this.renderedFrameCount += 1;
    const frame: RenderFrameEvidence = {
      renderedFrame: this.renderedFrameCount,
      timestampMs,
      intervalMs: this.lastRenderedAtMs === null ? null : Math.max(0, timestampMs - this.lastRenderedAtMs),
      centerChunk: chunkKey(this.centerChunk),
      missingDesiredChunks: this.getMissingDesiredCount(),
      missingVisibleChunks: this.getMissingVisibleCount(),
    };
    const receipt = this.activeTransition;
    if (receipt) {
      receipt.renderedFrames += 1;
      receipt.frameWindow.samples.push(toTransitionFrameSample(frame, 'post-crossing'));
      this.captureTransitionTargetIfCentered(receipt);
      const missingDesired = frame.missingDesiredChunks;
      const missingVisible = frame.missingVisibleChunks;
      if (missingDesired > 0) receipt.missing.desiredFrames += 1;
      if (missingVisible > 0) receipt.missing.visibleFrames += 1;
      receipt.missing.maxDesiredChunks = Math.max(receipt.missing.maxDesiredChunks, missingDesired);
      receipt.missing.maxVisibleChunks = Math.max(receipt.missing.maxVisibleChunks, missingVisible);

      const centeredOnTarget = frame.centerChunk === receipt.toChunk;
      const residentDesiredComplete = centeredOnTarget
        && receipt.target !== null
        && missingDesired === 0
        && missingVisible === 0;
      receipt.stableFrames = residentDesiredComplete ? receipt.stableFrames + 1 : 0;
      if (receipt.stableFrames >= REQUIRED_STABLE_RENDERED_FRAMES) {
        receipt.status = 'completed';
        receipt.completedAtRenderedFrame = this.renderedFrameCount;
        receipt.after = this.captureWorldSnapshot(player);
        this.finalizeReceiptEvidence(receipt, true);
        this.activeTransition = null;
      }
    }
    this.pushRenderHistory(frame);
    this.lastRenderedAtMs = timestampMs;
  }

  getTransitionLedger(): ChunkTransitionLedger {
    const ledger: ChunkTransitionLedger = {
      status: 'runtime-owned',
      detail: 'Receipts are opened by production player chunk changes, include a timestamped 250 ms pre-crossing render window, and complete after 30 contiguous rendered frames with the target desired ring fully resident.',
      requiredStableFrames: REQUIRED_STABLE_RENDERED_FRAMES,
      renderedFrames: this.renderedFrameCount,
      receiptCount: this.transitionReceipts.length,
      completedCount: this.transitionReceipts.filter((receipt) => receipt.status === 'completed').length,
      supersededCount: this.transitionReceipts.filter((receipt) => receipt.status === 'superseded').length,
      cancelledCount: this.transitionReceipts.filter((receipt) => receipt.status === 'cancelled').length,
      activeReceiptId: this.activeTransition?.id ?? null,
      receipts: this.transitionReceipts,
    };
    return JSON.parse(JSON.stringify(ledger)) as ChunkTransitionLedger;
  }

  cancelActiveTransition(reason: 'debug-teleport', player: TransitionPlayerState): void {
    const receipt = this.activeTransition;
    if (!receipt) return;
    receipt.status = 'cancelled';
    receipt.cancelledReason = reason;
    receipt.completedAtRenderedFrame = this.renderedFrameCount;
    receipt.after = this.captureWorldSnapshot(player);
    this.finalizeReceiptEvidence(receipt, false);
    this.activeTransition = null;
  }

  dispose(): void {
    for (const slot of this.workers) slot.worker.terminate();
    this.cancelPrewarm();
    for (const mesh of this.residents.values()) mesh.geometry.dispose();
    this.residents.clear();
    this.prewarmQueue.length = 0;
    this.queuedPrewarmKeys.clear();
    this.prewarmGeometry.dispose();
    this.clear();
  }

  private refreshTargets(): void {
    this.desiredResident.clear();
    this.desiredVisible.clear();
    for (let dz = -RESIDENT_RADIUS; dz <= RESIDENT_RADIUS; dz += 1) {
      for (let dx = -RESIDENT_RADIUS; dx <= RESIDENT_RADIUS; dx += 1) {
        const coord = { x: this.centerChunk.x + dx, z: this.centerChunk.z + dz };
        if (!isChunkInWorld(coord)) continue;
        const key = chunkKey(coord);
        this.desiredResident.set(key, coord);
        if (Math.max(Math.abs(dx), Math.abs(dz)) <= VISIBLE_RADIUS) this.desiredVisible.add(key);
      }
    }

    for (const [key, mesh] of this.residents) {
      if (!this.desiredResident.has(key)) {
        this.queuedPrewarmKeys.delete(key);
        if (this.prewarmingKey === key) this.cancelPrewarm();
        this.remove(mesh);
        mesh.geometry.dispose();
        this.residents.delete(key);
        this.unloadCount += 1;
        this.grappleEvidenceRevision += 1;
        this.encounterEvidenceRevision += 1;
        this.archiveFirstNightEvidenceRevision += 1;
      } else {
        mesh.visible = this.desiredVisible.has(key);
        if (mesh.visible) {
          this.queuedPrewarmKeys.delete(key);
          if (this.prewarmingKey === key) this.cancelPrewarm();
        }
      }
    }

    this.queue.length = 0;
    this.queuedKeys.clear();
    const buildingKeys = new Set(this.workers.flatMap((slot) => slot.key ? [slot.key] : []));
    const completedKeys = new Set(this.completed.map((payload) => payload.key));
    for (const [key, coord] of this.desiredResident) {
      if (this.residents.has(key) || buildingKeys.has(key) || completedKeys.has(key)) continue;
      this.queue.push(coord);
      this.queuedKeys.add(key);
    }
    this.queue.sort((left, right) => {
      const leftVisible = this.desiredVisible.has(chunkKey(left)) ? 0 : 1;
      const rightVisible = this.desiredVisible.has(chunkKey(right)) ? 0 : 1;
      return leftVisible - rightVisible || chunkDistance(left, this.centerChunk) - chunkDistance(right, this.centerChunk);
    });
  }

  private dispatchWorkers(): void {
    for (const slot of this.workers) {
      if (slot.busy) continue;
      const coord = this.queue.shift();
      if (!coord) return;
      const key = chunkKey(coord);
      this.queuedKeys.delete(key);
      slot.busy = true;
      slot.key = key;
      const activeReceipt = this.activeTransition;
      this.buildProvenance.set(key, {
        receiptId: activeReceipt?.target?.desiredKeys.includes(key) ? activeReceipt.id : null,
        provenance: activeReceipt?.target?.desiredKeys.includes(key)
          ? 'started-during-receipt'
          : 'inherited-inflight',
      });
      slot.worker.postMessage({ id: this.requestId, seed: this.seed, coord });
      this.requestId += 1;
    }
  }

  private handleWorkerResult(slot: WorkerSlot, payload: ChunkBuildPayload): void {
    const buildProvenance = this.buildProvenance.get(payload.key) ?? {
      receiptId: null,
      provenance: 'inherited-inflight' as const,
    };
    this.buildProvenance.delete(payload.key);
    slot.busy = false;
    slot.key = null;
    this.lastWorkerBuildMs = payload.buildMs;
    this.maxWorkerBuildMs = Math.max(this.maxWorkerBuildMs, payload.buildMs);
    this.pushRuntimeTimingSample('workerBuild', payload.key, payload.buildMs);
    if (this.activeTransition?.target?.desiredKeys.includes(payload.key)) {
      const provenance = buildProvenance.receiptId === this.activeTransition.id
        ? 'started-during-receipt'
        : 'inherited-inflight';
      addTimingSample(this.activeTransition.workerBuild, payload.key, payload.buildMs, provenance, false);
    }
    payload.workerTimingProvenance = {
      milliseconds: payload.buildMs,
      provenance: buildProvenance.provenance,
      receiptId: buildProvenance.receiptId,
    };
    if (this.desiredResident.has(payload.key)) this.completed.push(payload);
  }

  private commitOne(): void {
    const payload = this.completed.shift();
    if (!payload || !this.desiredResident.has(payload.key)) return;
    const startedAt = performance.now();
    const previousDigest = this.knownDigests.get(payload.key);
    if (previousDigest !== undefined && previousDigest !== payload.digest) {
      this.continuityFailures.push(`digest:${payload.key}:${previousDigest}->${payload.digest}`);
    }
    this.knownDigests.set(payload.key, payload.digest);

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(payload.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(payload.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(payload.colors, 3));
    geometry.setIndex(new Uint32BufferAttribute(payload.indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometry.userData.chunkKey = payload.key;
    geometry.userData.stats = payload.stats;
    geometry.userData.digest = payload.digest;

    const mesh = new Mesh(geometry, this.material);
    mesh.name = `Ardent/Chunk/${payload.key}`;
    mesh.position.set(payload.coord.x * CHUNK_SIZE, 0, payload.coord.z * CHUNK_SIZE);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = this.desiredVisible.has(payload.key);
    mesh.userData.chunkKey = payload.key;
    mesh.userData.strictVoxel = true;
    mesh.userData.ownedLandmarks = payload.ownedLandmarks.map((landmark) => ({
      id: landmark.id,
      ownerChunk: { ...landmark.ownerChunk },
      worldAnchor: { ...landmark.worldAnchor },
    }));
    mesh.userData.ownedGrappleAnchors = (payload.ownedGrappleAnchors ?? [])
      .map((anchor) => structuredClone(anchor));
    mesh.userData.ownedEncounterDefinitions = (payload.ownedEncounterDefinitions ?? [])
      .map((record) => ({
        definition: structuredClone(record.definition),
        metadataDigest: record.metadataDigest,
      }));
    mesh.userData.ownedArchiveFirstNightDefinitions = (payload.ownedArchiveFirstNightDefinitions ?? [])
      .map((record) => ({
        definition: structuredClone(record.definition),
        metadataDigest: record.metadataDigest,
      }));
    this.add(mesh);
    this.residents.set(payload.key, mesh);
    this.grappleEvidenceRevision += 1;
    this.encounterEvidenceRevision += 1;
    this.archiveFirstNightEvidenceRevision += 1;
    if (!mesh.visible) this.enqueuePrewarm(payload.key);
    this.loadCount += 1;
    this.lastCommitMs = performance.now() - startedAt;
    this.maxCommitMs = Math.max(this.maxCommitMs, this.lastCommitMs);
    this.pushRuntimeTimingSample('mainThreadCommit', payload.key, this.lastCommitMs);
    if (this.activeTransition?.target?.desiredKeys.includes(payload.key)) {
      addTimingSample(
        this.activeTransition.mainThreadCommit,
        payload.key,
        this.lastCommitMs,
        'committed-during-receipt',
        false,
      );
    }
  }

  private pushRuntimeTimingSample(
    name: WorldViewRuntimeTimingSample['name'],
    key: string,
    milliseconds: number,
  ): void {
    this.runtimeTimingSequence += 1;
    this.runtimeTimingSamples.push(Object.freeze({
      sequence: this.runtimeTimingSequence,
      name,
      key,
      milliseconds,
    }));
    if (this.runtimeTimingSamples.length > 512) {
      this.runtimeTimingSamples.splice(0, this.runtimeTimingSamples.length - 512);
    }
  }

  private enqueuePrewarm(key: string): void {
    if (this.queuedPrewarmKeys.has(key) || this.prewarmingKey === key) return;
    this.prewarmQueue.push(key);
    this.queuedPrewarmKeys.add(key);
  }

  private schedulePrewarm(): void {
    if (this.prewarmSuspended || this.prewarmingKey !== null) return;
    while (this.prewarmQueue.length > 0) {
      const key = this.prewarmQueue.shift();
      if (key === undefined) return;
      this.queuedPrewarmKeys.delete(key);
      const mesh = this.residents.get(key);
      if (!mesh || this.desiredVisible.has(key)) continue;
      const available = mesh.geometry.index?.count
        ?? mesh.geometry.getAttribute('position')?.count
        ?? 0;
      const drawStart = mesh.geometry.drawRange.start;
      const drawCount = Math.min(
        mesh.geometry.drawRange.count,
        Math.max(0, available - drawStart),
      );
      if (drawCount < 3) continue;
      this.prewarmingKey = key;
      this.prewarmDrawRange = Object.freeze({
        start: drawStart,
        count: mesh.geometry.drawRange.count,
      });
      // WebGLAttributes uploads the complete shared buffers before drawRange
      // is applied. One triangle therefore warms the real resident geometry
      // without charging the whole hidden chunk to the visible-frame budget.
      mesh.geometry.setDrawRange(drawStart, 3);
      this.prewarmMesh.geometry = mesh.geometry;
      this.prewarmMesh.visible = true;
      this.prewarmMesh.userData.submittedTriangles = 1;
      return;
    }
  }

  private finishPrewarm(): void {
    if (this.prewarmDrawRange !== null) {
      this.prewarmMesh.geometry.setDrawRange(
        this.prewarmDrawRange.start,
        this.prewarmDrawRange.count,
      );
    }
    this.prewarmMesh.visible = false;
    this.prewarmMesh.geometry = this.prewarmGeometry;
    this.prewarmMesh.userData.submittedTriangles = 0;
    this.prewarmDrawRange = null;
    this.prewarmingKey = null;
  }

  private cancelPrewarm(): void {
    this.finishPrewarm();
  }

  private selectPrehistoryFrames(crossingAtMs: number): RenderFrameEvidence[] {
    const threshold = crossingAtMs - PRE_TRANSITION_WINDOW_MS;
    let anchorIndex = -1;
    for (let index = this.renderHistory.length - 1; index >= 0; index -= 1) {
      const sample = this.renderHistory[index];
      if (sample && sample.timestampMs <= threshold) {
        anchorIndex = index;
        break;
      }
    }
    const startIndex = anchorIndex >= 0 ? anchorIndex : 0;
    return this.renderHistory
      .slice(startIndex)
      .filter((sample) => sample.timestampMs <= crossingAtMs);
  }

  private summarizePrehistory(
    crossingAtMs: number,
    samples: readonly RenderFrameEvidence[],
  ): TransitionPrehistoryEvidence {
    const first = samples[0];
    const coveredMs = first ? Math.max(0, crossingAtMs - first.timestampMs) : 0;
    const complete = coveredMs >= PRE_TRANSITION_WINDOW_MS;
    return {
      status: complete ? 'complete' : 'startup-shortfall',
      reason: complete
        ? 'A retained render frame at or before crossing minus 250 ms anchors the literal pre-crossing window.'
        : 'Fewer than 250 ms of rendered-frame history existed before this crossing; retained samples are reported without extrapolation.',
      requestedMs: PRE_TRANSITION_WINDOW_MS,
      crossingAtMs,
      windowStartedAtMs: first?.timestampMs ?? null,
      coveredMs,
      frameCount: samples.length,
      missingDesiredFrames: samples.filter((sample) => sample.missingDesiredChunks > 0).length,
      missingVisibleFrames: samples.filter((sample) => sample.missingVisibleChunks > 0).length,
      maxMissingDesiredChunks: samples.reduce((maximum, sample) => Math.max(maximum, sample.missingDesiredChunks), 0),
      maxMissingVisibleChunks: samples.reduce((maximum, sample) => Math.max(maximum, sample.missingVisibleChunks), 0),
    };
  }

  private pushRenderHistory(frame: RenderFrameEvidence): void {
    this.renderHistory.push(frame);
    const oldestAllowed = frame.timestampMs - RENDER_HISTORY_MS;
    while (this.renderHistory.length > 0 && (this.renderHistory[0]?.timestampMs ?? 0) < oldestAllowed) {
      this.renderHistory.shift();
    }
  }

  private captureWorldSnapshot(player: TransitionPlayerState): TransitionWorldSnapshot {
    return {
      player: clonePlayer(player),
      desiredKeys: [...this.desiredResident.keys()].sort(compareChunkKeys),
      residentKeys: [...this.residents.keys()].sort(compareChunkKeys),
    };
  }

  private captureTransitionTargetIfCentered(receipt: ChunkTransitionReceipt): void {
    if (receipt.target || chunkKey(this.centerChunk) !== receipt.toChunk) return;
    const before = new Set(receipt.before.desiredKeys);
    const desiredKeys = [...this.desiredResident.keys()].sort(compareChunkKeys);
    const desired = new Set(desiredKeys);
    receipt.target = {
      desiredKeys,
      residentKeysAtBinding: [...this.residents.keys()].sort(compareChunkKeys),
      addedKeys: desiredKeys.filter((key) => !before.has(key)),
      removedKeys: receipt.before.desiredKeys.filter((key) => !desired.has(key)),
      retainedKeys: desiredKeys.filter((key) => before.has(key)),
    };
    const residentAtBinding = new Set(receipt.target.residentKeysAtBinding);
    for (const payload of this.completed) {
      if (!desired.has(payload.key) || residentAtBinding.has(payload.key)) continue;
      addTimingSample(
        receipt.workerBuild,
        payload.key,
        payload.workerTimingProvenance?.milliseconds ?? payload.buildMs,
        'inherited-completed-before-binding',
        true,
      );
    }
  }

  private supersedeActiveTransition(nextId: string, player: TransitionPlayerState): void {
    const receipt = this.activeTransition;
    if (!receipt) return;
    receipt.status = 'superseded';
    receipt.supersededBy = nextId;
    receipt.completedAtRenderedFrame = this.renderedFrameCount;
    receipt.after = this.captureWorldSnapshot(player);
    this.finalizeReceiptEvidence(receipt, false);
    this.activeTransition = null;
  }

  private finalizeReceiptEvidence(receipt: ChunkTransitionReceipt, completed: boolean): void {
    finalizeFrameWindow(receipt.frameWindow, receipt.status);
    finalizeTimingEvidence(receipt.workerBuild);
    finalizeTimingEvidence(receipt.mainThreadCommit);
    this.finalizeDigestEvidence(receipt);
    this.finalizeLandmarkEvidence(receipt);

    const continuityStart = this.transitionContinuityBaselines.get(receipt.id) ?? this.continuityFailures.length;
    for (const failure of this.continuityFailures.slice(continuityStart)) {
      addReceiptIssue(receipt, `continuity:${failure}`);
    }
    if (receipt.missing.visibleFrames > 0) {
      addReceiptIssue(receipt, `missing-visible-frames:${receipt.missing.visibleFrames}`);
    }
    if (receipt.digests.mismatchCount > 0) {
      addReceiptIssue(receipt, `digest-mismatches:${receipt.digests.mismatchCount}`);
    }
    if (completed && receipt.digests.missingCount > 0) {
      addReceiptIssue(receipt, `missing-digests:${receipt.digests.missingCount}`);
    }
    if (receipt.landmarks.duplicateCount > 0) {
      addReceiptIssue(receipt, `duplicate-landmark-ids:${receipt.landmarks.duplicateCount}`);
    }
    if (completed && receipt.landmarks.transformMismatchCount > 0) {
      addReceiptIssue(receipt, `landmark-owner-transform-mismatches:${receipt.landmarks.transformMismatchCount}`);
    }

    if (completed) {
      if (!receipt.target) addReceiptIssue(receipt, 'target-ring-not-bound');
      if (receipt.stableFrames < REQUIRED_STABLE_RENDERED_FRAMES) {
        addReceiptIssue(receipt, `stable-frame-shortfall:${receipt.stableFrames}`);
      }
      if (chunkKey(this.centerChunk) !== receipt.toChunk) {
        addReceiptIssue(receipt, `center-chunk:${chunkKey(this.centerChunk)}!=${receipt.toChunk}`);
      }
      if (receipt.after?.player.chunkX !== this.centerChunk.x || receipt.after.player.chunkZ !== this.centerChunk.z) {
        addReceiptIssue(receipt, 'stable-player-chunk-does-not-match-world-center');
      }
      if (this.getMissingDesiredCount() > 0) addReceiptIssue(receipt, 'desired-ring-incomplete-at-finalization');
      if (this.getMissingVisibleCount() > 0) addReceiptIssue(receipt, 'visible-ring-incomplete-at-finalization');
      if (receipt.prehistory.status !== 'complete') addReceiptIssue(receipt, 'prehistory-window-shortfall');
    }

    if (`${receipt.before.player.chunkX}:${receipt.before.player.chunkZ}` !== receipt.fromChunk) {
      addReceiptIssue(receipt, 'before-player-chunk-does-not-match-from');
    }
    if (`${receipt.crossingPlayerAfter.chunkX}:${receipt.crossingPlayerAfter.chunkZ}` !== receipt.toChunk) {
      addReceiptIssue(receipt, 'crossing-player-chunk-does-not-match-to');
    }
    this.transitionDigestBaselines.delete(receipt.id);
    this.transitionContinuityBaselines.delete(receipt.id);
  }

  private finalizeDigestEvidence(receipt: ChunkTransitionReceipt): void {
    const baseline = this.transitionDigestBaselines.get(receipt.id) ?? new Map<string, string>();
    const residentBefore = new Set(receipt.before.residentKeys);
    const keys = receipt.target?.desiredKeys ?? [];
    const comparisons = keys.map((key): TransitionDigestComparison => {
      const before = baseline.get(key) ?? null;
      const after = this.knownDigests.get(key) ?? null;
      const revisit = before !== null && !residentBefore.has(key);
      if (after === null) return { key, before, after, revisit, equal: null, status: 'missing' };
      if (before === null) return { key, before, after, revisit, equal: null, status: 'new' };
      const equal = before === after;
      return { key, before, after, revisit, equal, status: equal ? 'verified' : 'mismatch' };
    });
    receipt.digests = {
      status: 'runtime-registry',
      comparisons,
      revisitCount: comparisons.filter((comparison) => comparison.revisit).length,
      revisitEqualityCount: comparisons.filter((comparison) => comparison.revisit && comparison.equal === true).length,
      equalityCount: comparisons.filter((comparison) => comparison.equal === true).length,
      mismatchCount: comparisons.filter((comparison) => comparison.status === 'mismatch').length,
      missingCount: comparisons.filter((comparison) => comparison.status === 'missing').length,
    };
  }

  private finalizeLandmarkEvidence(receipt: ChunkTransitionReceipt): void {
    const desiredKeys = receipt.target?.desiredKeys ?? [];
    const desired = new Set(desiredKeys);
    const idCounts = new Map<string, number>();
    const transformMismatches: string[] = [];
    let metadataRecordCount = 0;

    for (const key of desiredKeys) {
      const mesh = this.residents.get(key);
      if (!mesh) {
        transformMismatches.push(`${key}:missing-resident-chunk-mesh`);
        continue;
      }
      const [chunkX = Number.NaN, chunkZ = Number.NaN] = key.split(':').map(Number);
      const expectedMeshX = chunkX * CHUNK_SIZE;
      const expectedMeshZ = chunkZ * CHUNK_SIZE;
      if (mesh.userData.chunkKey !== key
          || mesh.position.x !== expectedMeshX
          || mesh.position.y !== 0
          || mesh.position.z !== expectedMeshZ) {
        transformMismatches.push(
          `${key}:chunk-mesh:expected(${expectedMeshX},0,${expectedMeshZ}):actual(${mesh.position.x},${mesh.position.y},${mesh.position.z})`,
        );
      }

      const metadata = mesh.userData.ownedLandmarks;
      if (!Array.isArray(metadata)) {
        transformMismatches.push(`${key}:missing-owned-landmark-metadata`);
        continue;
      }
      for (const record of metadata as ChunkBuildPayload['ownedLandmarks']) {
        metadataRecordCount += 1;
        idCounts.set(record.id, (idCounts.get(record.id) ?? 0) + 1);
        const expected = LANDMARKS.find((landmark) => landmark.id === record.id);
        if (!expected) {
          transformMismatches.push(`${key}:${record.id}:unknown-landmark-id`);
          continue;
        }
        const expectedOwner = worldToChunk(expected.anchor.x, expected.anchor.z);
        const expectedOwnerKey = chunkKey(expectedOwner);
        const expectedY = landmarkBaseY(this.seed, expected);
        if (record.ownerChunk.x !== expectedOwner.x
            || record.ownerChunk.z !== expectedOwner.z
            || key !== expectedOwnerKey
            || record.worldAnchor.x !== expected.anchor.x
            || record.worldAnchor.y !== expectedY
            || record.worldAnchor.z !== expected.anchor.z) {
          transformMismatches.push(
            `${key}:${record.id}:expected-owner(${expectedOwnerKey})-anchor(${expected.anchor.x},${expectedY},${expected.anchor.z})`
            + `:actual-owner(${chunkKey(record.ownerChunk)})-anchor(${record.worldAnchor.x},${record.worldAnchor.y},${record.worldAnchor.z})`,
          );
        }
      }
    }

    const expectedRelevant = LANDMARKS.filter((landmark) => desired.has(chunkKey(worldToChunk(
      landmark.anchor.x,
      landmark.anchor.z,
    ))));
    for (const expected of expectedRelevant) {
      const observed = idCounts.get(expected.id) ?? 0;
      if (observed === 0) transformMismatches.push(`${expected.id}:missing-live-owned-landmark-metadata`);
    }
    const duplicateIds = [...idCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([id]) => id)
      .sort();

    receipt.landmarks = {
      status: 'live-resident-owned-metadata',
      reason: 'Every desired resident chunk mesh carries worker-produced owned landmark IDs, authoritative owner coordinates, and world anchors. This evidence inspects those live records and their committed owner-mesh transforms.',
      ids: [...idCounts.keys()].sort(),
      duplicateIds,
      duplicateCount: duplicateIds.reduce((total, id) => total + (idCounts.get(id) ?? 1) - 1, 0),
      transformScope: 'live-resident-owned-landmark-metadata',
      inspectedResidentChunks: desiredKeys.filter((key) => this.residents.has(key)).length,
      metadataRecordCount,
      transformMismatches,
      transformMismatchCount: transformMismatches.length,
    };
  }

  private getMissingDesiredCount(): number {
    let missing = 0;
    for (const key of this.desiredResident.keys()) {
      if (!this.residents.has(key)) missing += 1;
    }
    return missing;
  }

  private getMissingVisibleCount(): number {
    let missing = 0;
    for (const key of this.desiredVisible) {
      if (!this.residents.has(key)) missing += 1;
    }
    return missing;
  }
}

function clonePlayer(player: TransitionPlayerState): TransitionPlayerState {
  return { ...player };
}

function createTimingEvidence(reason: string): TransitionTimingEvidence {
  return { status: 'pending', reason, samples: [], sampleCount: 0, totalMs: 0, maxMs: 0 };
}

function addTimingSample(
  evidence: TransitionTimingEvidence,
  key: string,
  milliseconds: number,
  provenance: TransitionTimingSample['provenance'],
  builtBeforeBinding: boolean,
): void {
  evidence.samples.push({ key, milliseconds, provenance, builtBeforeBinding });
}

function finalizeTimingEvidence(evidence: TransitionTimingEvidence): void {
  evidence.sampleCount = evidence.samples.length;
  evidence.totalMs = evidence.samples.reduce((total, sample) => total + sample.milliseconds, 0);
  evidence.maxMs = evidence.samples.reduce((maximum, sample) => Math.max(maximum, sample.milliseconds), 0);
  if (evidence.sampleCount > 0) {
    evidence.status = 'exact-samples';
  } else {
    evidence.status = 'not-observed';
    evidence.reason = `${evidence.reason} No target-ring chunk reached this stage during the receipt.`;
  }
}

function createDigestEvidence(): TransitionDigestEvidence {
  return {
    status: 'pending',
    comparisons: [],
    revisitCount: 0,
    revisitEqualityCount: 0,
    equalityCount: 0,
    mismatchCount: 0,
    missingCount: 0,
  };
}

function createPendingLandmarkEvidence(): TransitionLandmarkEvidence {
  return {
    status: 'pending',
    reason: 'Awaiting target-ring completion.',
    ids: [],
    duplicateIds: [],
    duplicateCount: 0,
    transformScope: 'live-resident-owned-landmark-metadata',
    inspectedResidentChunks: 0,
    metadataRecordCount: 0,
    transformMismatches: [],
    transformMismatchCount: 0,
  };
}

function createFrameWindow(
  crossingAtMs: number,
  prehistory: readonly RenderFrameEvidence[],
): TransitionFrameWindowEvidence {
  return {
    status: 'tracking',
    reason: 'Collecting every production render interval through the 30-frame stable tail.',
    crossingAtMs,
    completedAtMs: null,
    preCrossingDurationMs: prehistory[0] ? crossingAtMs - prehistory[0].timestampMs : 0,
    postCrossingDurationMs: 0,
    crossingToCompletionMs: null,
    totalWindowDurationMs: 0,
    frameSampleCount: prehistory.length,
    sampleCount: 0,
    samples: prehistory.map((frame, index) => ({
      ...toTransitionFrameSample(frame, 'pre-crossing'),
      // The first retained timestamp anchors the bounded window; its previous
      // endpoint lies outside the receipt and is therefore not summarized.
      intervalMs: index === 0 ? null : frame.intervalMs,
    })),
    intervalMs: { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 },
    framesOver16_7Ms: 0,
    framesOver25Ms: 0,
    framesOver33Ms: 0,
    framesOver50Ms: 0,
  };
}

function toTransitionFrameSample(
  frame: RenderFrameEvidence,
  phase: TransitionFrameSample['phase'],
): TransitionFrameSample {
  return { ...frame, phase };
}

function finalizeFrameWindow(
  evidence: TransitionFrameWindowEvidence,
  status: ChunkTransitionReceipt['status'],
): void {
  const first = evidence.samples[0];
  const last = evidence.samples.at(-1);
  const intervals = evidence.samples.flatMap((sample) => sample.intervalMs === null ? [] : [sample.intervalMs]);
  const summary = summarizeNumbers(intervals);
  evidence.status = status;
  evidence.reason = status === 'completed'
    ? 'Finalized at the 30th contiguous rendered frame with the target desired ring fully resident.'
    : status === 'superseded'
      ? 'Finalized when a later production player crossing superseded this target.'
      : status === 'cancelled'
        ? 'Finalized by the explicit debug-teleport cancellation policy; no teleport receipt was emitted.'
        : 'Transition is still tracking.';
  evidence.completedAtMs = last?.timestampMs ?? null;
  evidence.preCrossingDurationMs = first ? Math.max(0, evidence.crossingAtMs - first.timestampMs) : 0;
  evidence.postCrossingDurationMs = last ? Math.max(0, last.timestampMs - evidence.crossingAtMs) : 0;
  evidence.crossingToCompletionMs = status === 'completed' ? evidence.postCrossingDurationMs : null;
  evidence.totalWindowDurationMs = first && last ? Math.max(0, last.timestampMs - first.timestampMs) : 0;
  evidence.frameSampleCount = evidence.samples.length;
  evidence.sampleCount = intervals.length;
  evidence.intervalMs = summary;
  evidence.framesOver16_7Ms = intervals.filter((interval) => interval > 16.7).length;
  evidence.framesOver25Ms = intervals.filter((interval) => interval > 25).length;
  evidence.framesOver33Ms = intervals.filter((interval) => interval > 33).length;
  evidence.framesOver50Ms = intervals.filter((interval) => interval > 50).length;
}

function summarizeNumbers(values: readonly number[]): TransitionFrameWindowEvidence['intervalMs'] {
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

function addReceiptIssue(receipt: ChunkTransitionReceipt, issue: string): void {
  if (!receipt.issues.includes(issue)) receipt.issues.push(issue);
}

function freezePlainCopy<T>(source: T): T {
  const copy = structuredClone(source);
  return freezePlainValue(copy);
}

function freezePlainValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  for (const child of Object.values(value)) freezePlainValue(child);
  return Object.freeze(value) as T;
}

function compareChunkKeys(left: string, right: string): number {
  const [leftX = 0, leftZ = 0] = left.split(':').map(Number);
  const [rightX = 0, rightZ = 0] = right.split(':').map(Number);
  return leftX - rightX || leftZ - rightZ;
}
