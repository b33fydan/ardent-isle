import type { WebGLRenderer } from 'three';

export interface PerfSnapshot {
  sampleCount: number;
  measuredFrameCount: number;
  warmupFramesRemaining: number;
  fps: number;
  frameMs: { mean: number; p50: number; p95: number; p99: number; max: number };
  onePercentLowFps: number;
  framesOver16_7Ms: number;
  framesOver25Ms: number;
  framesOver33Ms: number;
  framesOver50Ms: number;
  longTasks: number;
  renderer: {
    calls: number;
    triangles: number;
    points: number;
    lines: number;
    geometries: number;
    textures: number;
    programs: number | null;
    programsStatus: 'measured' | 'unavailable';
  };
  scene: {
    objects: number;
    meshes: number;
    instancedMeshes: number;
    visibleInstanceCapacity: number;
    usedInstances: number;
    uniqueMaterials: number;
  };
  collision: {
    walkCellCount: number;
    proxyCount: null;
    proxyCountStatus: 'not-applicable-direct-heightfield';
    totalQueries: number;
    queriesPerFrame: number;
    corrections: number;
  };
  timings: Record<string, { last: number; mean: number; p50: number; p95: number; max: number }>;
}

interface SceneCounts {
  objects: number;
  meshes: number;
  instancedMeshes: number;
  visibleInstanceCapacity: number;
  usedInstances: number;
  uniqueMaterials: number;
}

export interface PerfActivityTotals {
  readonly collisionQueries: number;
  readonly collisionCorrections: number;
  readonly collisionMilliseconds: number;
}

const FRAME_WARMUP_COUNT = 120;
const FRAME_WINDOW_SIZE = 240;
const MAX_TIMING_SAMPLES = 7_200;

export class PerfMonitor {
  private readonly renderer: WebGLRenderer;
  private readonly frames: number[] = [];
  private readonly timings = new Map<string, number[]>();
  private lastFrameNow = 0;
  private warmupFramesRemaining = FRAME_WARMUP_COUNT;
  private measuredFrameCount = 0;
  private framesOver16_7Ms = 0;
  private framesOver25Ms = 0;
  private framesOver33Ms = 0;
  private framesOver50Ms = 0;
  private longTasks = 0;
  private sceneCounts: SceneCounts = {
    objects: 0,
    meshes: 0,
    instancedMeshes: 0,
    visibleInstanceCapacity: 0,
    usedInstances: 0,
    uniqueMaterials: 0,
  };
  private collisionWalkCellCount = 0;
  private collisionQueries = 0;
  private collisionCorrections = 0;
  private collisionMilliseconds = 0;
  private observer: PerformanceObserver | null = null;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    if ('PerformanceObserver' in window) {
      try {
        this.observer = new PerformanceObserver((list) => {
          this.longTasks += list.getEntries().length;
        });
        this.observer.observe({ type: 'longtask', buffered: true });
      } catch {
        this.observer = null;
      }
    }
  }

  frame(nowMs: number): void {
    if (this.lastFrameNow > 0) {
      const interval = nowMs - this.lastFrameNow;
      if (this.warmupFramesRemaining > 0) {
        this.warmupFramesRemaining -= 1;
      } else {
        pushBounded(this.frames, interval, FRAME_WINDOW_SIZE);
        this.measuredFrameCount += 1;
        if (interval > 16.7) this.framesOver16_7Ms += 1;
        if (interval > 25) this.framesOver25Ms += 1;
        if (interval > 33.3) this.framesOver33Ms += 1;
        if (interval > 50) this.framesOver50Ms += 1;
      }
    }
    this.lastFrameNow = nowMs;
  }

  measure<T>(label: string, task: () => T): T {
    const start = performance.now();
    try {
      return task();
    } finally {
      const samples = this.timings.get(label) ?? [];
      pushBounded(samples, performance.now() - start, MAX_TIMING_SAMPLES);
      this.timings.set(label, samples);
    }
  }

  record(label: string, milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return;
    const samples = this.timings.get(label) ?? [];
    pushBounded(samples, milliseconds, MAX_TIMING_SAMPLES);
    this.timings.set(label, samples);
    if (label === 'collision') this.collisionMilliseconds += milliseconds;
  }

  recordCollisionActivity(queries: number, corrected: boolean): void {
    if (!Number.isFinite(queries) || queries < 0) return;
    this.collisionQueries += Math.floor(queries);
    if (corrected) this.collisionCorrections += 1;
  }

  setCollisionWalkCellCount(count: number): void {
    this.collisionWalkCellCount = Math.max(0, Math.floor(count));
  }

  setSceneCounts(counts: SceneCounts): void {
    this.sceneCounts = counts;
  }

  /** Monotonic counters for exact fixed-update deltas in runtime receipts. */
  getActivityTotals(): PerfActivityTotals {
    return Object.freeze({
      collisionQueries: this.collisionQueries,
      collisionCorrections: this.collisionCorrections,
      collisionMilliseconds: this.collisionMilliseconds,
    });
  }

  reset(): void {
    this.frames.length = 0;
    this.timings.clear();
    this.warmupFramesRemaining = FRAME_WARMUP_COUNT;
    this.measuredFrameCount = 0;
    this.framesOver16_7Ms = 0;
    this.framesOver25Ms = 0;
    this.framesOver33Ms = 0;
    this.framesOver50Ms = 0;
    this.collisionQueries = 0;
    this.collisionCorrections = 0;
    this.collisionMilliseconds = 0;
    this.longTasks = 0;
    this.lastFrameNow = performance.now();
  }

  snapshot(): PerfSnapshot {
    const frame = summarize(this.frames);
    const timingSnapshot: PerfSnapshot['timings'] = {};
    for (const [label, values] of this.timings) {
      const summary = summarize(values);
      timingSnapshot[label] = {
        last: values.at(-1) ?? 0,
        mean: summary.mean,
        p50: summary.p50,
        p95: summary.p95,
        max: summary.max,
      };
    }
    const programs = this.renderer.info.programs;
    return {
      sampleCount: this.frames.length,
      measuredFrameCount: this.measuredFrameCount,
      warmupFramesRemaining: this.warmupFramesRemaining,
      fps: frame.mean > 0 ? 1000 / frame.mean : 0,
      frameMs: frame,
      onePercentLowFps: frame.p99 > 0 ? 1000 / frame.p99 : 0,
      framesOver16_7Ms: this.framesOver16_7Ms,
      framesOver25Ms: this.framesOver25Ms,
      framesOver33Ms: this.framesOver33Ms,
      framesOver50Ms: this.framesOver50Ms,
      longTasks: this.longTasks,
      renderer: {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        points: this.renderer.info.render.points,
        lines: this.renderer.info.render.lines,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        programs: programs ? programs.length : null,
        programsStatus: programs ? 'measured' : 'unavailable',
      },
      scene: { ...this.sceneCounts },
      collision: {
        walkCellCount: this.collisionWalkCellCount,
        proxyCount: null,
        proxyCountStatus: 'not-applicable-direct-heightfield',
        totalQueries: this.collisionQueries,
        queriesPerFrame: this.measuredFrameCount > 0
          ? this.collisionQueries / this.measuredFrameCount
          : 0,
        corrections: this.collisionCorrections,
      },
      timings: timingSnapshot,
    };
  }
}

function pushBounded(samples: number[], value: number, maximum: number): void {
  samples.push(value);
  if (samples.length > maximum) samples.splice(0, samples.length - maximum);
}

function summarize(samples: readonly number[]): PerfSnapshot['frameMs'] {
  if (samples.length === 0) return { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const percentile = (fraction: number): number => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))] ?? 0;
  return {
    mean,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: sorted.at(-1) ?? 0,
  };
}
