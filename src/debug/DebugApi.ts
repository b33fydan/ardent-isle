import type { PerfSnapshot } from '../perf/PerfMonitor.ts';
import type { ChunkTransitionLedger, WorldViewStats } from '../app/WorldView.ts';
import type { GrappleReceiptLedgerSnapshot } from '../perf/GrappleReceiptLedger.ts';
import type { PlayerActionSnapshot } from '../player/action/index.ts';
import type { PlayerInputSnapshot } from '../player/Input.ts';

export interface InstrumentationSnapshot {
  performance: PerfSnapshot;
  streaming: WorldViewStats;
  transitions: ChunkTransitionLedger;
  grapple: GrappleReceiptLedgerSnapshot;
  grapplePerformance: {
    readonly status: 'measured' | 'pending';
    readonly targetQuery: PerfSnapshot['timings'][string] | null;
    readonly grappleUpdate: PerfSnapshot['timings'][string] | null;
    readonly gatesP95Ms: {
      readonly targetQuery: 0.25;
      readonly grappleUpdate: 0.5;
    };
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
  };
  action: {
    state: PlayerActionSnapshot['state'];
    grounded: boolean;
    facing: { x: number; z: number };
    aim: { x: number; z: number };
    input: PlayerInputSnapshot['grapple'];
    source: PlayerInputSnapshot['source'];
    selectedAnchorId: string | null;
    selectedSocket: { x: number; y: number; z: number } | null;
    selectedLanding: { x: number; y: number; z: number } | null;
    distance: number | null;
    eligible: boolean;
    lockedTargetId: string | null;
    pullProgress: number;
    cableProgress: number;
    tetherPhase: 'hidden' | 'preview' | 'flight' | 'taut';
    latestFailure: PlayerActionSnapshot['failureReason'];
    safeRecoveryPoint: { x: number; y: number; z: number };
    nearbyEligibleAnchorIds: string[];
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
