import type { ChunkCoord } from "../world/types.ts";

/** Plain world-space data only. Grapple truth never retains Three.js objects. */
export interface GrappleVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GrappleAimWorld {
  readonly x: number;
  readonly z: number;
}

export interface GrappleAnchorDefinition {
  readonly id: string;
  readonly routeId: string;
  readonly socket: GrappleVec3;
  readonly landing: GrappleVec3;
  readonly ownerChunk: ChunkCoord;
  readonly maxRange: number;
  readonly priority: number;
  readonly enabled: boolean;
}

/**
 * Residency is explicit so selection can distinguish an authored invalid
 * landing from a fact that simply is not available in the resident world.
 */
export interface GrappleAnchorRecord {
  readonly definition: GrappleAnchorDefinition;
  readonly expectedDigest: string;
  readonly socketDigest: string;
  readonly landingDigest: string;
  readonly socketResident: boolean;
  readonly landingResident: boolean;
}

export const GRAPPLE_FAILURE_REASONS = [
  "none",
  "no-aim",
  "no-candidate",
  "out-of-range",
  "outside-cone",
  "occluded",
  "invalid-landing",
  "target-unavailable",
  "released-before-latch",
  "released-grounded",
  "released-airborne",
  "path-blocked",
  "recovery-volume",
  "fall-timeout",
  "input-disabled",
  "input-disconnected",
] as const;

export type GrappleFailureReason = (typeof GRAPPLE_FAILURE_REASONS)[number];

/** Detailed target diagnostics remain separate from attempt-level failures. */
export const GRAPPLE_TARGET_REJECTION_REASONS = [
  "no-aim",
  "disabled",
  "target-unavailable",
  "out-of-range",
  "outside-cone",
  "vertical-out-of-range",
  "occluded",
  "invalid-landing",
] as const;

export type GrappleTargetRejectionReason =
  (typeof GRAPPLE_TARGET_REJECTION_REASONS)[number];

export type GrappleScore = readonly [
  negativeAimDot: number,
  roundedDistanceSquared: number,
  authoredPriority: number,
  stableAnchorId: string,
];

export interface GrappleOccupancy {
  /** Integer voxel coordinates. True means the voxel blocks grapple truth. */
  readonly isSolidVoxel: (worldX: number, worldY: number, worldZ: number) => boolean;
}
