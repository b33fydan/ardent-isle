import { Vector3 } from 'three';

import { resolveHeightfieldMove, sampleHeightfieldCollision } from '../collision/index.ts';
import type { WorldSeed } from '../world/index.ts';
import type { PerfMonitor } from '../perf/PerfMonitor.ts';
import type { TerrainProbe } from '../player/DebugPlayerMotor.ts';

const PROBE_DIRECTIONS = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export class HeightfieldTerrainProbe implements TerrainProbe {
  private readonly result = new Vector3();
  private readonly directResult = new Vector3();
  private readonly xResult = new Vector3();
  private readonly zResult = new Vector3();

  constructor(
    private readonly seed: WorldSeed,
    private readonly perf?: PerfMonitor,
  ) {
    // Five cells are sampled for each clearance-aware move probe. The count is
    // reported as the direct active-neighborhood walk-cell footprint rather
    // than inventing a separate collision-proxy structure.
    this.perf?.setCollisionWalkCellCount(PROBE_DIRECTIONS.length);
  }

  getHeight(worldX: number, worldZ: number): number {
    const startedAt = performance.now();
    const sample = sampleHeightfieldCollision(this.seed, worldX, worldZ);
    this.perf?.recordCollisionActivity(1, false);
    this.perf?.record('collision', performance.now() - startedAt);
    return sample.insideWorld ? sample.groundY : 0;
  }

  resolveHorizontalMove(
    from: Readonly<Vector3>,
    desired: Readonly<Vector3>,
    radius: number,
  ): Vector3 {
    const startedAt = performance.now();
    const direct = this.tryMove(from, desired.x, desired.z, radius, this.directResult);
    if (direct !== null) {
      this.perf?.recordCollisionActivity(PROBE_DIRECTIONS.length, false);
      this.perf?.record('collision', performance.now() - startedAt);
      return this.result.set(direct.x, direct.y, direct.z);
    }

    const xOnly = this.tryMove(from, desired.x, from.z, radius, this.xResult);
    const zOnly = this.tryMove(from, from.x, desired.z, radius, this.zResult);
    const xDistance = xOnly ? Math.abs(xOnly.x - from.x) : 0;
    const zDistance = zOnly ? Math.abs(zOnly.z - from.z) : 0;
    const selected = xDistance >= zDistance ? xOnly : zOnly;
    this.perf?.recordCollisionActivity(PROBE_DIRECTIONS.length * 3, true);
    this.perf?.record('collision', performance.now() - startedAt);
    return selected
      ? this.result.set(selected.x, selected.y, selected.z)
      : this.result.copy(from);
  }

  private tryMove(
    from: Readonly<Vector3>,
    worldX: number,
    worldZ: number,
    radius: number,
    target: Vector3,
  ): Readonly<Vector3> | null {
    let centerY = from.y;
    for (const [dx, dz] of PROBE_DIRECTIONS) {
      const resolution = resolveHeightfieldMove(
        this.seed,
        from,
        { x: worldX + dx * radius, z: worldZ + dz * radius },
        { maxStepUp: 1, maxDrop: 2, clearanceVoxels: 2 },
      );
      if (!resolution.moved && resolution.reason !== 'ok') return null;
      if (dx === 0 && dz === 0) centerY = resolution.position.y;
    }
    return target.set(worldX, centerY, worldZ);
  }
}
