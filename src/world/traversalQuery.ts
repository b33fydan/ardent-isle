import { DEFAULT_WORLD_SEED } from "./constants.ts";
import { isCellInWorld } from "./coords.ts";
import { sampleVoxel, sampleWorldCell } from "./generator.ts";
import { findRetrievalSpanRecoveryVolume } from "./retrievalSpan.ts";
import type {
  RecoveryVolumeDefinition,
  VoxelSample,
  WorldPoint3,
  WorldSeed,
} from "./types.ts";

export type OccupancyBlocker = VoxelSample["source"] | "world-edge" | null;

export interface WorldOccupancySample {
  readonly cell: WorldPoint3;
  readonly solid: boolean;
  readonly blocker: OccupancyBlocker;
}

export type LandingRejection = "none" | "world-edge" | "uneven-support" | "blocked-clearance";

export interface LandingProbeSample {
  readonly x: number;
  readonly z: number;
  readonly cellX: number;
  readonly cellZ: number;
  readonly groundY: number | null;
  readonly clear: boolean;
}

export interface LandingValidation {
  readonly valid: boolean;
  readonly reason: LandingRejection;
  readonly probes: readonly LandingProbeSample[];
}

export interface LineOfSightSample {
  readonly clear: boolean;
  readonly intervalCount: number;
  readonly inspectedSampleCount: number;
  readonly blocker: OccupancyBlocker;
  readonly blockerCell: WorldPoint3 | null;
}

export interface TraversalWorldAdapter {
  /** Structural match for grapple targeting's renderer-free occupancy seam. */
  readonly isSolidVoxel: (worldX: number, worldY: number, worldZ: number) => boolean;
  readonly sampleOccupancy: (value: WorldPoint3) => WorldOccupancySample;
  readonly validateLanding: (
    landing: WorldPoint3,
    radius?: number,
    clearanceVoxels?: number,
  ) => LandingValidation;
  readonly sampleLineOfSight: (
    start: WorldPoint3,
    end: WorldPoint3,
    maximumStep?: number,
  ) => LineOfSightSample;
  readonly findRecoveryVolume: (value: WorldPoint3) => RecoveryVolumeDefinition | null;
}

function voxelCell(value: WorldPoint3): WorldPoint3 {
  return Object.freeze({
    x: Math.floor(value.x),
    y: Math.floor(value.y),
    z: Math.floor(value.z),
  });
}

function sameVoxelCell(left: WorldPoint3, right: WorldPoint3): boolean {
  return left.x === right.x && left.y === right.y && left.z === right.z;
}

export function sampleTraversalOccupancy(
  seed: WorldSeed,
  value: WorldPoint3,
): WorldOccupancySample {
  const sampledCell = voxelCell(value);
  if (!isCellInWorld(sampledCell.x, sampledCell.z)) {
    return Object.freeze({ cell: sampledCell, solid: true, blocker: "world-edge" as const });
  }
  const voxel = sampleVoxel(seed, sampledCell.x, sampledCell.y, sampledCell.z);
  return Object.freeze({
    cell: sampledCell,
    solid: voxel?.solid ?? false,
    blocker: voxel?.solid ? voxel.source : null,
  });
}

export function validateTraversalLanding(
  seed: WorldSeed,
  landing: WorldPoint3,
  radius = 0.34,
  clearanceVoxels = 2,
): LandingValidation {
  if (!Number.isFinite(radius) || radius < 0) {
    throw new RangeError("Landing radius must be a finite non-negative number");
  }
  if (!Number.isInteger(clearanceVoxels) || clearanceVoxels < 1) {
    throw new RangeError("Landing clearance must be a positive integer voxel count");
  }

  const offsets = [
    [0, 0],
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
  ] as const;
  const probes: LandingProbeSample[] = [];
  let reason: LandingRejection = "none";

  for (const [dx, dz] of offsets) {
    const x = landing.x + dx;
    const z = landing.z + dz;
    const cellX = Math.floor(x);
    const cellZ = Math.floor(z);
    const terrain = sampleWorldCell(seed, cellX, cellZ);
    if (!terrain) {
      reason = reason === "none" ? "world-edge" : reason;
      probes.push(Object.freeze({ x, z, cellX, cellZ, groundY: null, clear: false }));
      continue;
    }

    let clear = true;
    for (let offsetY = 0; offsetY < clearanceVoxels; offsetY += 1) {
      const voxel = sampleVoxel(seed, cellX, Math.floor(landing.y) + offsetY, cellZ);
      if (voxel?.solid) {
        clear = false;
        break;
      }
    }
    if (terrain.height !== landing.y && reason === "none") reason = "uneven-support";
    if (!clear && reason === "none") reason = "blocked-clearance";
    probes.push(Object.freeze({ x, z, cellX, cellZ, groundY: terrain.height, clear }));
  }

  return Object.freeze({
    valid: reason === "none",
    reason,
    probes: Object.freeze(probes),
  });
}

export function sampleTraversalLineOfSight(
  seed: WorldSeed,
  start: WorldPoint3,
  end: WorldPoint3,
  maximumStep = 0.25,
): LineOfSightSample {
  if (!Number.isFinite(maximumStep) || maximumStep <= 0) {
    throw new RangeError("Line-of-sight step must be a finite positive number");
  }
  const distance = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
  const intervalCount = Math.max(1, Math.ceil(distance / maximumStep));
  const launchCell = voxelCell(start);
  const targetCell = voxelCell(end);
  let inspectedSampleCount = 0;

  for (let index = 1; index < intervalCount; index += 1) {
    const amount = index / intervalCount;
    const value = pointBetween(start, end, amount);
    const currentCell = voxelCell(value);
    // Ignore every sub-sample still inside the launch or target cell, not just
    // the mathematical endpoints. The target bracket is presentation-only.
    if (sameVoxelCell(currentCell, launchCell) || sameVoxelCell(currentCell, targetCell)) continue;
    inspectedSampleCount += 1;
    const occupancy = sampleTraversalOccupancy(seed, value);
    if (!occupancy.solid) continue;
    return Object.freeze({
      clear: false,
      intervalCount,
      inspectedSampleCount,
      blocker: occupancy.blocker,
      blockerCell: occupancy.cell,
    });
  }

  return Object.freeze({
    clear: true,
    intervalCount,
    inspectedSampleCount,
    blocker: null,
    blockerCell: null,
  });
}

function pointBetween(start: WorldPoint3, end: WorldPoint3, amount: number): WorldPoint3 {
  return {
    x: start.x + (end.x - start.x) * amount,
    y: start.y + (end.y - start.y) * amount,
    z: start.z + (end.z - start.z) * amount,
  };
}

export function createTraversalWorldAdapter(
  seed: WorldSeed = DEFAULT_WORLD_SEED,
): TraversalWorldAdapter {
  return Object.freeze({
    isSolidVoxel: (worldX: number, worldY: number, worldZ: number) =>
      sampleTraversalOccupancy(seed, { x: worldX, y: worldY, z: worldZ }).solid,
    sampleOccupancy: (value: WorldPoint3) => sampleTraversalOccupancy(seed, value),
    validateLanding: (landing: WorldPoint3, radius = 0.34, clearanceVoxels = 2) =>
      validateTraversalLanding(seed, landing, radius, clearanceVoxels),
    sampleLineOfSight: (start: WorldPoint3, end: WorldPoint3, maximumStep = 0.25) =>
      sampleTraversalLineOfSight(seed, start, end, maximumStep),
    findRecoveryVolume: findRetrievalSpanRecoveryVolume,
  });
}
