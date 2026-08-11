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
  chunkDistance,
  chunkKey,
  isChunkInWorld,
  worldToChunk,
  type ChunkCoord,
  type WorldSeed,
} from '../world/index.ts';
import type { ChunkBuildPayload } from './chunk.worker.ts';

interface WorkerSlot {
  readonly worker: Worker;
  busy: boolean;
  key: string | null;
}

export interface WorldViewStats {
  centerChunk: ChunkCoord;
  activeChunks: number;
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
}

const VISIBLE_RADIUS = 2;
const RESIDENT_RADIUS = 3;
const WORKER_COUNT = 2;

export class WorldView extends Group {
  readonly continuityFailures: string[] = [];

  private readonly residents = new Map<string, Mesh>();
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

  constructor(
    private readonly seed: WorldSeed,
    private readonly material: Material,
  ) {
    super();
    this.name = 'Ardent/StreamedWorld';
    for (let index = 0; index < WORKER_COUNT; index += 1) {
      const worker = new Worker(new URL('./chunk.worker.ts', import.meta.url), { type: 'module' });
      const slot: WorkerSlot = { worker, busy: false, key: null };
      worker.onmessage = (event: MessageEvent<ChunkBuildPayload>) => this.handleWorkerResult(slot, event.data);
      worker.onerror = (event) => {
        const key = slot.key ?? 'unknown';
        this.continuityFailures.push(`worker:${key}:${event.message}`);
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
    }
    this.commitOne();
    this.dispatchWorkers();
  }

  get readyForPlay(): boolean {
    return this.getMissingVisibleCount() === 0 && this.desiredVisible.size > 0;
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

  getStats(): WorldViewStats {
    return {
      centerChunk: { ...this.centerChunk },
      activeChunks: this.getActiveKeys().length,
      residentChunks: this.residents.size,
      queuedChunks: this.queue.length,
      buildingChunks: this.workers.filter((worker) => worker.busy).length,
      completedChunks: this.completed.length,
      missingVisibleChunks: this.getMissingVisibleCount(),
      loadCount: this.loadCount,
      unloadCount: this.unloadCount,
      lastWorkerBuildMs: this.lastWorkerBuildMs,
      maxWorkerBuildMs: this.maxWorkerBuildMs,
      lastCommitMs: this.lastCommitMs,
      maxCommitMs: this.maxCommitMs,
    };
  }

  dispose(): void {
    for (const slot of this.workers) slot.worker.terminate();
    for (const mesh of this.residents.values()) mesh.geometry.dispose();
    this.residents.clear();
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
        this.remove(mesh);
        mesh.geometry.dispose();
        this.residents.delete(key);
        this.unloadCount += 1;
      } else {
        mesh.visible = this.desiredVisible.has(key);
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
      slot.worker.postMessage({ id: this.requestId, seed: this.seed, coord });
      this.requestId += 1;
    }
  }

  private handleWorkerResult(slot: WorkerSlot, payload: ChunkBuildPayload): void {
    slot.busy = false;
    slot.key = null;
    this.lastWorkerBuildMs = payload.buildMs;
    this.maxWorkerBuildMs = Math.max(this.maxWorkerBuildMs, payload.buildMs);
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
    this.add(mesh);
    this.residents.set(payload.key, mesh);
    this.loadCount += 1;
    this.lastCommitMs = performance.now() - startedAt;
    this.maxCommitMs = Math.max(this.maxCommitMs, this.lastCommitMs);
  }

  private getMissingVisibleCount(): number {
    let missing = 0;
    for (const key of this.desiredVisible) {
      if (!this.residents.has(key)) missing += 1;
    }
    return missing;
  }
}

