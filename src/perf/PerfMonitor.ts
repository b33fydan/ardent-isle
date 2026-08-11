import type { WebGLRenderer } from 'three';

export interface PerfSnapshot {
  sampleCount: number;
  fps: number;
  frameMs: { mean: number; p50: number; p95: number; p99: number; max: number };
  onePercentLowFps: number;
  framesOver33Ms: number;
  framesOver50Ms: number;
  longTasks: number;
  renderer: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  scene: { objects: number; meshes: number; instancedMeshes: number };
  timings: Record<string, { last: number; p95: number; max: number }>;
}

interface SceneCounts {
  objects: number;
  meshes: number;
  instancedMeshes: number;
}

const MAX_SAMPLES = 7_200;

export class PerfMonitor {
  private readonly frames: number[] = [];
  private readonly timings = new Map<string, number[]>();
  private lastFrameNow = 0;
  private longTasks = 0;
  private sceneCounts: SceneCounts = { objects: 0, meshes: 0, instancedMeshes: 0 };
  private observer: PerformanceObserver | null = null;

  constructor(private readonly renderer: WebGLRenderer) {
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
    if (this.lastFrameNow > 0) pushBounded(this.frames, nowMs - this.lastFrameNow);
    this.lastFrameNow = nowMs;
  }

  measure<T>(label: string, task: () => T): T {
    const start = performance.now();
    try {
      return task();
    } finally {
      const samples = this.timings.get(label) ?? [];
      pushBounded(samples, performance.now() - start);
      this.timings.set(label, samples);
    }
  }

  record(label: string, milliseconds: number): void {
    const samples = this.timings.get(label) ?? [];
    pushBounded(samples, milliseconds);
    this.timings.set(label, samples);
  }

  setSceneCounts(counts: SceneCounts): void {
    this.sceneCounts = counts;
  }

  reset(): void {
    this.frames.length = 0;
    this.timings.clear();
    this.longTasks = 0;
    this.lastFrameNow = performance.now();
  }

  snapshot(): PerfSnapshot {
    const frame = summarize(this.frames);
    const timingSnapshot: PerfSnapshot['timings'] = {};
    for (const [label, values] of this.timings) {
      const summary = summarize(values);
      timingSnapshot[label] = { last: values.at(-1) ?? 0, p95: summary.p95, max: summary.max };
    }
    return {
      sampleCount: this.frames.length,
      fps: frame.mean > 0 ? 1000 / frame.mean : 0,
      frameMs: frame,
      onePercentLowFps: frame.p99 > 0 ? 1000 / frame.p99 : 0,
      framesOver33Ms: this.frames.filter((value) => value > 33.3).length,
      framesOver50Ms: this.frames.filter((value) => value > 50).length,
      longTasks: this.longTasks,
      renderer: {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      },
      scene: { ...this.sceneCounts },
      timings: timingSnapshot,
    };
  }
}

function pushBounded(samples: number[], value: number): void {
  samples.push(value);
  if (samples.length > MAX_SAMPLES) samples.splice(0, samples.length - MAX_SAMPLES);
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
