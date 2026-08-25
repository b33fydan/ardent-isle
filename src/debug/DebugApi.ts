import type { PerfSnapshot } from '../perf/PerfMonitor.ts';
import type { ChunkTransitionLedger, WorldViewStats } from '../app/WorldView.ts';
import type {
  CombatReceiptCoordinationSnapshot,
  CombatReceiptLedgerSnapshot,
} from '../perf/CombatReceiptLedger.ts';
import type { GrappleReceiptLedgerSnapshot } from '../perf/GrappleReceiptLedger.ts';
import type { ArchiveLoopLedgerSnapshot } from '../perf/ArchiveLoopReceiptLedger.ts';
import type { PlayerActionSnapshot } from '../player/action/index.ts';
import type { PlayerInputSnapshot } from '../player/Input.ts';
import type {
  CombatEvent,
  DirectionalHitVolume,
  GroundedEncounterSnapshot,
} from '../combat/index.ts';

export interface InstrumentationSnapshot {
  performance: PerfSnapshot;
  streaming: WorldViewStats;
  transitions: ChunkTransitionLedger;
  grapple: GrappleReceiptLedgerSnapshot;
  combat: CombatReceiptLedgerSnapshot;
  archive: ArchiveLoopLedgerSnapshot;
  grapplePerformance: {
    readonly status: 'measured' | 'pending';
    readonly targetQuery: PerfSnapshot['timings'][string] | null;
    readonly grappleUpdate: PerfSnapshot['timings'][string] | null;
    readonly gatesP95Ms: {
      readonly targetQuery: 0.25;
      readonly grappleUpdate: 0.5;
    };
  };
  combatPerformance: {
    readonly status: 'measured' | 'pending';
    readonly targetQuery: PerfSnapshot['timings'][string] | null;
    readonly grappleUpdate: PerfSnapshot['timings'][string] | null;
    readonly actionUpdate: PerfSnapshot['timings'][string] | null;
    readonly encounterUpdate: PerfSnapshot['timings'][string] | null;
    readonly gatesP95Ms: {
      readonly frame: CombatReceiptLedgerSnapshot['gates']['frameP95Ms'];
      readonly targetQuery: CombatReceiptLedgerSnapshot['gates']['targetQueryP95Ms'];
      readonly grappleUpdate: CombatReceiptLedgerSnapshot['gates']['grappleUpdateP95Ms'];
      readonly encounterUpdate: CombatReceiptLedgerSnapshot['gates']['encounterUpdateP95Ms'];
    };
    readonly actionFrameMaximumMs: CombatReceiptLedgerSnapshot['gates']['actionFrameMaximumMs'];
  };
}

export interface ArdentTextState {
  mode: 'intro' | 'exploring' | 'error';
  coordinateSystem: string;
  player: {
    worldX: number;
    worldY: number;
    worldZ: number;
    velocityX: number;
    velocityZ: number;
    chunkX: number;
    chunkZ: number;
    health: PlayerActionSnapshot['health'];
    maxHealth: PlayerActionSnapshot['maxHealth'];
  };
  presentation: {
    fixedUpdate: number;
    renderFrame: number;
    alpha: number;
    authority: 'shared-player-camera-alpha';
    player: {
      previous: { x: number; y: number; z: number };
      current: { x: number; y: number; z: number };
      rendered: { x: number; y: number; z: number };
      ndc: { x: number; y: number };
    };
    camera: {
      previousOffset: { x: number; y: number; z: number };
      currentOffset: { x: number; y: number; z: number };
      presentedOffset: { x: number; y: number; z: number };
      renderedFocus: { x: number; y: number; z: number };
      yawOffsetDegrees: { previous: number; current: number; presented: number };
    };
  };
  action: {
    state: PlayerActionSnapshot['state'];
    grounded: boolean;
    facing: { x: number; z: number };
    aim: { x: number; z: number };
    input: PlayerInputSnapshot['grapple'];
    primaryInput: PlayerInputSnapshot['primary'];
    dodgeInput: PlayerInputSnapshot['dodge'];
    interactInput: PlayerInputSnapshot['interact'];
    source: PlayerInputSnapshot['source'];
    selectedAnchorId: string | null;
    selectedTargetKind: 'fixed-anchor' | 'fixed-combat-socket' | null;
    selectedTargetId: string | null;
    selectedTargetDigest: string | null;
    selectedSocket: { x: number; y: number; z: number } | null;
    selectedLanding: { x: number; y: number; z: number } | null;
    distance: number | null;
    eligible: boolean;
    lockedTargetId: string | null;
    lockedTargetKind: PlayerActionSnapshot['lockedTargetKind'];
    lockedTargetDigest: PlayerActionSnapshot['lockedTargetDigest'];
    pullProgress: number;
    cableProgress: number;
    combatPhaseUpdate: PlayerActionSnapshot['combatPhaseUpdate'];
    tetherPhase: 'hidden' | 'preview' | 'flight' | 'taut';
    latestFailure: PlayerActionSnapshot['failureReason'];
    safeRecoveryPoint: { x: number; y: number; z: number };
    nearbyEligibleAnchorIds: string[];
  };
  combat: {
    resident: boolean;
    encounterId: GroundedEncounterSnapshot['encounterId'];
    enemyId: GroundedEncounterSnapshot['enemy']['id'];
    phase: GroundedEncounterSnapshot['enemy']['phase'];
    phaseUpdate: GroundedEncounterSnapshot['enemy']['phaseUpdate'];
    enemyPosition: GroundedEncounterSnapshot['enemy']['position'];
    enemyFacing: GroundedEncounterSnapshot['enemy']['facing'];
    enemyHealth: GroundedEncounterSnapshot['enemy']['health'];
    enemyMaxHealth: GroundedEncounterSnapshot['enemy']['maxHealth'];
    enemyDefeated: GroundedEncounterSnapshot['enemy']['defeated'];
    enemyAttackSequenceId: GroundedEncounterSnapshot['enemy']['attackSequenceId'];
    playerAttackSequenceId: PlayerActionSnapshot['attackSequenceId'];
    playerAttackStepIndex: PlayerActionSnapshot['attackStepIndex'];
    playerAttackChainQueued: PlayerActionSnapshot['attackChainQueued'];
    dodgeInvulnerable: PlayerActionSnapshot['dodgeInvulnerable'];
    playerAttackHitVolume: DirectionalHitVolume | null;
    enemyAttackHitVolume: DirectionalHitVolume | null;
    wardWindow: {
      readonly firstUpdate: 6;
      readonly lastUpdate: 35;
      readonly currentUpdate: number;
      readonly open: boolean;
    } | null;
    socketEligible: PlayerActionSnapshot['combatSelection']['eligible'];
    socketId: PlayerActionSnapshot['combatSelection']['targetId'];
    socketDigest: PlayerActionSnapshot['combatSelection']['targetDigest'];
    hitstopRemainingUpdates: GroundedEncounterSnapshot['hitstopRemainingUpdates'];
    persistenceStatus: GroundedEncounterSnapshot['persistence']['status'];
    stateDigest: GroundedEncounterSnapshot['stateDigest'];
    lastEvent: CombatEvent | null;
  };
  archive: {
    resourceState: 'locked' | 'available' | 'carried' | 'spent';
    interactionTarget: {
      kind: 'ward-ember' | 'beacon-cell';
      id: string;
      eligible: boolean;
      invalidReason: string | null;
      cell: { x: number; z: number } | null;
    } | null;
    carriedCount: 0 | 1;
    previewCell: { x: number; z: number } | null;
    beaconCell: { x: number; z: number } | null;
    beaconPlaced: boolean;
    cyclePhase: 'day' | 'dusk-return' | 'dusk-arming' | 'night' | 'first-dawn';
    phaseUpdate: number;
    duskRemainingUpdates: number;
    pulse: { active: boolean; remainingPresentationUpdates: number };
    encounterLifecycle: 'cinder' | 'interlude' | 'first-night' | 'complete';
    nightEnemy: { id: string; phase: GroundedEncounterSnapshot['enemy']['phase'] } | null;
    nightOutcome: 'pending' | 'defeated';
    lastEvent: { type: string; fixedUpdate: number } | null;
    persistence: {
      status: 'matched' | 'migrated' | 'quarantined';
      errorCode: string | null;
      issues: readonly string[];
    };
    stateDigest: string;
  };
  world: {
    seed: number;
    activeChunks: string[];
    queuedChunks: string[];
    crossedBoundaries: number;
    landmarks: Array<{ id: string; name: string; worldX: number; worldZ: number; loaded: boolean }>;
    continuityFailures: string[];
  };
  performance: PerfSnapshot;
}

export interface ArdentDebugApi {
  getState(): ArdentTextState;
  getMetrics(): PerfSnapshot;
  getInstrumentation(): InstrumentationSnapshot;
  getCombatCoordination(receiptId: string): CombatReceiptCoordinationSnapshot;
  resetMetrics(): void;
  startPlaying(): void;
  teleport(worldX: number, worldZ: number): void;
  runTraversal(): Promise<Record<string, unknown>>;
}

declare global {
  interface Window {
    render_game_to_text: () => string;
    advanceTime: (milliseconds: number) => void;
    __ARDENT__: ArdentDebugApi;
  }
}

export function installDebugApi(api: ArdentDebugApi, advanceTime: (milliseconds: number) => void): void {
  window.__ARDENT__ = api;
  window.render_game_to_text = () => JSON.stringify(api.getState());
  window.advanceTime = advanceTime;
}
