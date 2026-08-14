import { Vector3 } from 'three';

import { sampleHeightfieldCollision, type MoveResolution } from '../collision/index.ts';
import type { WorldSeed } from '../world/index.ts';
import type { PerfMonitor } from '../perf/PerfMonitor.ts';
import type { TerrainProbe } from '../player/DebugPlayerMotor.ts';
import type { PlainPoint3, SupportSample } from '../player/action/index.ts';
import { findRetrievalSpanRecoveryVolume, sampleVoxel } from '../world/index.ts';
import {
  ImmutableHeightfieldCollisionCache,
  ImmutableVoxelOccupancyCache,
} from './ImmutableWorldQueryCache.ts';

const PROBE_DIRECTIONS = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const RADIUS_PROBE_DIRECTIONS = PROBE_DIRECTIONS.slice(1);
const SUPPORT_CONTACT_TOLERANCE = 0.12;
const SUPPORT_MAX_STEP_UP = 1;
const SUPPORT_MAX_DROP = 2;

export class HeightfieldTerrainProbe implements TerrainProbe {
  private readonly result = new Vector3();
  private readonly directResult = new Vector3();
  private readonly xResult = new Vector3();
  private readonly zResult = new Vector3();
  private readonly seed: WorldSeed;
  private readonly perf?: PerfMonitor;
  private readonly heightfieldCache: ImmutableHeightfieldCollisionCache;
  private readonly voxelCache: ImmutableVoxelOccupancyCache;

  constructor(seed: WorldSeed, perf?: PerfMonitor) {
    this.seed = seed;
    this.perf = perf;
    this.heightfieldCache = new ImmutableHeightfieldCollisionCache(
      (x, z, clearanceVoxels) => sampleHeightfieldCollision(this.seed, x, z, clearanceVoxels),
    );
    this.voxelCache = new ImmutableVoxelOccupancyCache(
      (x, y, z) => sampleVoxel(this.seed, x, y, z)?.solid ?? false,
    );
    // Five cells are sampled for each clearance-aware move probe. The count is
    // reported as the direct active-neighborhood walk-cell footprint rather
    // than inventing a separate collision-proxy structure.
    this.perf?.setCollisionWalkCellCount(PROBE_DIRECTIONS.length);
  }

  getHeight(worldX: number, worldZ: number): number {
    const startedAt = performance.now();
    const sample = this.heightfieldCache.get(worldX, worldZ);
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

  sampleSupport(position: PlainPoint3, radius = 0.34): SupportSample {
    const startedAt = performance.now();
    const center = this.heightfieldCache.get(position.x, position.z);
    this.perf?.recordCollisionActivity(1, false);
    const centerValid = center.insideWorld && !center.blocked;
    let footprintGroundY = centerValid ? center.groundY : position.y;
    let footprintSupported = centerValid;
    let clear = centerValid;

    for (const [directionX, directionZ] of RADIUS_PROBE_DIRECTIONS) {
      const probeX = position.x + directionX * radius;
      const probeZ = position.z + directionZ * radius;
      const sample = this.heightfieldCache.get(probeX, probeZ);
      this.perf?.recordCollisionActivity(1, false);
      if (!sample.insideWorld || sample.blocked) {
        footprintSupported = false;
        clear = false;
        continue;
      }
      footprintGroundY = Math.max(footprintGroundY, sample.groundY);
      if (
        !centerValid
        || sample.groundY - center.groundY > SUPPORT_MAX_STEP_UP
        || center.groundY - sample.groundY > SUPPORT_MAX_DROP
      ) {
        footprintSupported = false;
      }
    }

    if (clear) {
      clear = this.hasBodyClearance(position.x, position.z, footprintGroundY);
      for (const [directionX, directionZ] of RADIUS_PROBE_DIRECTIONS) {
        if (!this.hasBodyClearance(
          position.x + directionX * radius,
          position.z + directionZ * radius,
          footprintGroundY,
        )) clear = false;
      }
    }
    const touchingFootprint = Math.abs(position.y - footprintGroundY) <= SUPPORT_CONTACT_TOLERANCE;
    const result = Object.freeze({
      // The highest accepted footprint cell owns feet height. This raises the
      // motor as its radius enters a legal step and retains that height during
      // descent only until the trailing radius clears the upper cell.
      supported: footprintSupported && touchingFootprint && clear,
      groundY: footprintGroundY,
      clear,
      inRecovery: findRetrievalSpanRecoveryVolume(position) !== null,
    });
    this.perf?.record('collision', performance.now() - startedAt);
    return result;
  }

  private hasBodyClearance(worldX: number, worldZ: number, feetY: number): boolean {
    for (let y = Math.floor(feetY); y <= Math.floor(feetY + 1.8); y += 1) {
      if (this.voxelCache.isSolidVoxel(Math.floor(worldX), y, Math.floor(worldZ))) return false;
    }
    return true;
  }

  private tryMove(
    from: Readonly<Vector3>,
    worldX: number,
    worldZ: number,
    radius: number,
    target: Vector3,
  ): Readonly<Vector3> | null {
    let footprintY = Number.NEGATIVE_INFINITY;
    for (const [dx, dz] of PROBE_DIRECTIONS) {
      const resolution = this.resolveCachedMove(
        from,
        { x: worldX + dx * radius, z: worldZ + dz * radius },
      );
      if (!resolution.moved && resolution.reason !== 'ok') return null;
      footprintY = Math.max(footprintY, resolution.position.y);
    }
    return target.set(worldX, footprintY, worldZ);
  }

  private resolveCachedMove(
    from: Readonly<{ x: number; y: number; z: number }>,
    desired: Readonly<{ x: number; z: number }>,
  ): MoveResolution {
    const sample = this.heightfieldCache.get(desired.x, desired.z, 2);
    let reason: MoveResolution['reason'] = 'ok';
    if (!sample.insideWorld) reason = 'world-edge';
    else if (sample.blocked) reason = 'blocker';
    else if (sample.groundY - from.y > 1) reason = 'step-too-high';
    else if (from.y - sample.groundY > 2) reason = 'drop-too-far';

    if (reason !== 'ok') {
      return Object.freeze({
        position: Object.freeze({ ...from }),
        moved: false,
        reason,
        sample,
      });
    }
    return Object.freeze({
      position: Object.freeze({ x: desired.x, y: sample.groundY, z: desired.z }),
      moved: desired.x !== from.x || desired.z !== from.z || sample.groundY !== from.y,
      reason,
      sample,
    });
  }
}
