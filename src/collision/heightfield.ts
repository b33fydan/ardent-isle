import { MAX_VOXEL_Y } from "../world/constants.ts";
import { isCellInWorld } from "../world/coords.ts";
import { sampleVoxel, sampleWorldCell } from "../world/generator.ts";
import type { BlockerKind, WorldSeed } from "../world/types.ts";

export interface HeightfieldCollisionSample {
  readonly cellX: number;
  readonly cellZ: number;
  readonly insideWorld: boolean;
  readonly groundY: number;
  readonly blocked: boolean;
  readonly blocker: BlockerKind | "world-edge" | null;
  readonly maxNeighborStep: number;
}

export interface WorldPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ResolveMoveOptions {
  readonly maxStepUp?: number;
  readonly maxDrop?: number;
  readonly clearanceVoxels?: number;
}

export interface MoveResolution {
  readonly position: WorldPosition;
  readonly moved: boolean;
  readonly reason: "ok" | "world-edge" | "blocker" | "step-too-high" | "drop-too-far";
  readonly sample: HeightfieldCollisionSample;
}

function classifySolidSource(source: "terrain" | "feature" | "landmark"): BlockerKind | null {
  if (source === "landmark") return "landmark";
  if (source === "feature") return "boulder";
  return null;
}

export function sampleHeightfieldCollision(
  seed: WorldSeed,
  x: number,
  z: number,
  clearanceVoxels = 2,
): HeightfieldCollisionSample {
  if (!Number.isInteger(clearanceVoxels) || clearanceVoxels < 1) {
    throw new RangeError("Collision clearance must be a positive integer voxel count");
  }
  const cellX = Math.floor(x);
  const cellZ = Math.floor(z);
  const cell = sampleWorldCell(seed, cellX, cellZ);
  if (!cell || !isCellInWorld(cellX, cellZ)) {
    return Object.freeze({
      cellX,
      cellZ,
      insideWorld: false,
      groundY: Number.NEGATIVE_INFINITY,
      blocked: true,
      blocker: "world-edge" as const,
      maxNeighborStep: Number.POSITIVE_INFINITY,
    });
  }

  let blocker: BlockerKind | null = null;
  for (let y = cell.height; y < Math.min(cell.height + clearanceVoxels, MAX_VOXEL_Y + 1); y += 1) {
    const voxel = sampleVoxel(seed, cellX, y, cellZ);
    if (!voxel?.solid) continue;
    blocker = classifySolidSource(voxel.source);
    if (voxel.source === "feature") blocker = cell.blocker ?? "tree";
    break;
  }

  let maxNeighborStep = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const neighbor = sampleWorldCell(seed, cellX + dx, cellZ + dz);
    if (neighbor) maxNeighborStep = Math.max(maxNeighborStep, Math.abs(neighbor.height - cell.height));
  }

  return Object.freeze({
    cellX,
    cellZ,
    insideWorld: true,
    groundY: cell.height,
    blocked: blocker !== null,
    blocker,
    maxNeighborStep,
  });
}

export function resolveHeightfieldMove(
  seed: WorldSeed,
  from: WorldPosition,
  desired: Readonly<{ x: number; z: number }>,
  options: ResolveMoveOptions = {},
): MoveResolution {
  const maxStepUp = options.maxStepUp ?? 1;
  const maxDrop = options.maxDrop ?? 3;
  const sample = sampleHeightfieldCollision(seed, desired.x, desired.z, options.clearanceVoxels ?? 2);

  let reason: MoveResolution["reason"] = "ok";
  if (!sample.insideWorld) reason = "world-edge";
  else if (sample.blocked) reason = "blocker";
  else if (sample.groundY - from.y > maxStepUp) reason = "step-too-high";
  else if (from.y - sample.groundY > maxDrop) reason = "drop-too-far";

  if (reason !== "ok") {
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

