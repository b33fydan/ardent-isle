import type { PerfSnapshot } from '../perf/PerfMonitor.ts';
import type { ChunkTransitionLedger, WorldViewStats } from '../app/WorldView.ts';

export interface InstrumentationSnapshot {
  performance: PerfSnapshot;
  streaming: WorldViewStats;
  transitions: ChunkTransitionLedger;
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
