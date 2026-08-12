import type {
  GrappleAimWorld,
  GrappleAnchorRecord,
  GrappleFailureReason,
  GrappleOccupancy,
  GrappleScore,
  GrappleTargetRejectionReason,
  GrappleVec3,
} from "./types.ts";
import { canonicalizeGrappleAnchor, grappleAnchorDigest } from "./anchors.ts";

export const GRAPPLE_TARGETING_DEFAULTS = Object.freeze({
  minimumRange: 2.25,
  maximumRangeCap: 12,
  aimHalfAngleDegrees: 50,
  aimDeadzone: 0.35,
  maximumSocketAbove: 8,
  maximumSocketBelow: 3,
  lineOfSightStep: 0.25,
  landingRadius: 0.34,
  landingClearanceHeight: 1.8,
});

export interface GrappleTargetingOptions {
  readonly minimumRange?: number;
  readonly maximumRangeCap?: number;
  readonly aimHalfAngleDegrees?: number;
  readonly aimDeadzone?: number;
  readonly maximumSocketAbove?: number;
  readonly maximumSocketBelow?: number;
  readonly lineOfSightStep?: number;
  readonly landingRadius?: number;
  readonly landingClearanceHeight?: number;
}

export interface GrappleLineOfSightResult {
  readonly clear: boolean;
  readonly sampleCount: number;
  readonly blockedVoxel: Readonly<{ x: number; y: number; z: number }> | null;
}

export interface GrappleLandingClearanceResult {
  readonly clear: boolean;
  readonly reason: "none" | "blocked-clearance" | "unsupported" | "uneven-support";
  readonly sampleCount: number;
  readonly blockedVoxel: Readonly<{ x: number; y: number; z: number }> | null;
  readonly unsupportedVoxel: Readonly<{ x: number; y: number; z: number }> | null;
}

export interface GrappleCandidateEvaluation {
  readonly anchor: GrappleAnchorRecord;
  readonly anchorId: string;
  readonly eligible: boolean;
  readonly rejectionReasons: readonly GrappleTargetRejectionReason[];
  readonly aimDot: number;
  readonly distance: number;
  readonly distanceSquared: number;
  readonly verticalOffset: number;
  readonly score: GrappleScore;
  readonly lineOfSightSamples: number;
  readonly landingClearanceSamples: number;
}

export interface GrappleSelection {
  readonly failureReason: Extract<GrappleFailureReason, "none" | "no-aim" | "no-candidate">;
  readonly selected: GrappleCandidateEvaluation | null;
  /** Stable ID order for receipts, independent of generation/request order. */
  readonly evaluations: readonly GrappleCandidateEvaluation[];
}

export interface SelectGrappleAnchorInput extends GrappleTargetingOptions {
  readonly playerChest: GrappleVec3;
  readonly aimWorld: GrappleAimWorld;
  readonly anchors: readonly GrappleAnchorRecord[];
  readonly occupancy: GrappleOccupancy;
}

function requireFinite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite, received ${value}`);
  return value;
}

function requirePositive(label: string, value: number): number {
  requireFinite(label, value);
  if (value <= 0) throw new RangeError(`${label} must be greater than zero`);
  return value;
}

function voxelAt(point: GrappleVec3): Readonly<{ x: number; y: number; z: number }> {
  return Object.freeze({ x: Math.floor(point.x), y: Math.floor(point.y), z: Math.floor(point.z) });
}

function sameVoxel(
  a: Readonly<{ x: number; y: number; z: number }>,
  b: Readonly<{ x: number; y: number; z: number }>,
): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

export function testGrappleLineOfSight(
  start: GrappleVec3,
  end: GrappleVec3,
  occupancy: GrappleOccupancy,
  maximumStep: number = GRAPPLE_TARGETING_DEFAULTS.lineOfSightStep,
): GrappleLineOfSightResult {
  const step = requirePositive("Line-of-sight maximumStep", maximumStep);
  const dx = requireFinite("Line-of-sight delta x", end.x - start.x);
  const dy = requireFinite("Line-of-sight delta y", end.y - start.y);
  const dz = requireFinite("Line-of-sight delta z", end.z - start.z);
  const distance = Math.hypot(dx, dy, dz);
  const intervals = Math.max(1, Math.ceil(distance / step));
  const launchVoxel = voxelAt(start);
  let sampleCount = 0;

  for (let index = 1; index < intervals; index += 1) {
    const t = index / intervals;
    const voxel = voxelAt({
      x: start.x + dx * t,
      y: start.y + dy * t,
      z: start.z + dz * t,
    });
    // The launch cell contains the Wayfarer and is intentionally ignored. The
    // target bracket itself is non-solid, so occupancy must still report any
    // unrelated terrain/feature occupying the socket cell.
    if (sameVoxel(voxel, launchVoxel)) continue;
    sampleCount += 1;
    if (occupancy.isSolidVoxel(voxel.x, voxel.y, voxel.z)) {
      return Object.freeze({ clear: false, sampleCount, blockedVoxel: voxel });
    }
  }
  return Object.freeze({ clear: true, sampleCount, blockedVoxel: null });
}

export function testGrappleLandingClearance(
  landing: GrappleVec3,
  occupancy: GrappleOccupancy,
  radius: number = GRAPPLE_TARGETING_DEFAULTS.landingRadius,
  clearanceHeight: number = GRAPPLE_TARGETING_DEFAULTS.landingClearanceHeight,
): GrappleLandingClearanceResult {
  requireFinite("Landing x", landing.x);
  requireFinite("Landing y", landing.y);
  requireFinite("Landing z", landing.z);
  requireFinite("Landing radius", radius);
  if (radius < 0) throw new RangeError("Landing radius must not be negative");
  const height = requirePositive("Landing clearance height", clearanceHeight);
  const probes = [
    [0, 0],
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
  ] as const;
  const lowestY = Math.floor(landing.y + 1e-6);
  const highestY = Math.floor(landing.y + height - 1e-6);
  // Landing coordinates are feet positions. Sampling immediately below the
  // feet keeps this query on the same voxel convention as authored pads:
  // terrain height 6 occupies y <= 5 and the player stands at y = 6.
  const supportY = Math.floor(landing.y - 1e-6);
  let sampleCount = 0;

  for (const [offsetX, offsetZ] of probes) {
    const x = Math.floor(landing.x + offsetX);
    const z = Math.floor(landing.z + offsetZ);
    for (let y = lowestY; y <= highestY; y += 1) {
      sampleCount += 1;
      if (occupancy.isSolidVoxel(x, y, z)) {
        return Object.freeze({
          clear: false,
          reason: "blocked-clearance" as const,
          sampleCount,
          blockedVoxel: Object.freeze({ x, y, z }),
          unsupportedVoxel: null,
        });
      }
    }
  }

  let supportedProbeCount = 0;
  let firstUnsupportedVoxel: Readonly<{ x: number; y: number; z: number }> | null = null;
  for (const [offsetX, offsetZ] of probes) {
    const x = Math.floor(landing.x + offsetX);
    const z = Math.floor(landing.z + offsetZ);
    sampleCount += 1;
    if (occupancy.isSolidVoxel(x, supportY, z)) {
      supportedProbeCount += 1;
    } else if (firstUnsupportedVoxel === null) {
      firstUnsupportedVoxel = Object.freeze({ x, y: supportY, z });
    }
  }

  if (supportedProbeCount !== probes.length) {
    return Object.freeze({
      clear: false,
      reason: supportedProbeCount === 0 ? "unsupported" as const : "uneven-support" as const,
      sampleCount,
      blockedVoxel: null,
      unsupportedVoxel: firstUnsupportedVoxel,
    });
  }
  return Object.freeze({
    clear: true,
    reason: "none" as const,
    sampleCount,
    blockedVoxel: null,
    unsupportedVoxel: null,
  });
}

export function compareGrappleScores(a: GrappleScore, b: GrappleScore): number {
  for (let index = 0; index < 3; index += 1) {
    const delta = (a[index] as number) - (b[index] as number);
    if (delta !== 0) return delta;
  }
  return a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : 0;
}

function targetFactsAvailable(anchor: GrappleAnchorRecord): boolean {
  return (
    anchor.socketResident
    && anchor.landingResident
    && anchor.expectedDigest === grappleAnchorDigest(anchor.definition)
    && anchor.socketDigest === anchor.expectedDigest
    && anchor.landingDigest === anchor.expectedDigest
  );
}

function targetRecordSortKey(anchor: GrappleAnchorRecord): string {
  return [
    anchor.definition.id,
    canonicalizeGrappleAnchor(anchor.definition),
    anchor.expectedDigest,
    anchor.socketDigest,
    anchor.landingDigest,
    anchor.socketResident ? "1" : "0",
    anchor.landingResident ? "1" : "0",
  ].join("|");
}

function freezeEvaluation(
  value: Omit<GrappleCandidateEvaluation, "rejectionReasons" | "score"> & {
    readonly rejectionReasons: GrappleTargetRejectionReason[];
    readonly score: [number, number, number, string];
  },
): GrappleCandidateEvaluation {
  return Object.freeze({
    ...value,
    rejectionReasons: Object.freeze(value.rejectionReasons),
    score: Object.freeze(value.score),
  });
}

export function selectGrappleAnchor(input: SelectGrappleAnchorInput): GrappleSelection {
  const minimumRange = requirePositive(
    "Target minimumRange",
    input.minimumRange ?? GRAPPLE_TARGETING_DEFAULTS.minimumRange,
  );
  const maximumRangeCap = requirePositive(
    "Target maximumRangeCap",
    input.maximumRangeCap ?? GRAPPLE_TARGETING_DEFAULTS.maximumRangeCap,
  );
  const aimHalfAngleDegrees = requirePositive(
    "Target aimHalfAngleDegrees",
    input.aimHalfAngleDegrees ?? GRAPPLE_TARGETING_DEFAULTS.aimHalfAngleDegrees,
  );
  if (aimHalfAngleDegrees >= 90) throw new RangeError("Target aimHalfAngleDegrees must be below 90");
  const aimDeadzone = requireFinite(
    "Target aimDeadzone",
    input.aimDeadzone ?? GRAPPLE_TARGETING_DEFAULTS.aimDeadzone,
  );
  if (aimDeadzone < 0) throw new RangeError("Target aimDeadzone must not be negative");
  const maximumSocketAbove = requirePositive(
    "Target maximumSocketAbove",
    input.maximumSocketAbove ?? GRAPPLE_TARGETING_DEFAULTS.maximumSocketAbove,
  );
  const maximumSocketBelow = requirePositive(
    "Target maximumSocketBelow",
    input.maximumSocketBelow ?? GRAPPLE_TARGETING_DEFAULTS.maximumSocketBelow,
  );
  const lineOfSightStep = requirePositive(
    "Target lineOfSightStep",
    input.lineOfSightStep ?? GRAPPLE_TARGETING_DEFAULTS.lineOfSightStep,
  );
  const landingRadius = input.landingRadius ?? GRAPPLE_TARGETING_DEFAULTS.landingRadius;
  const landingClearanceHeight = input.landingClearanceHeight
    ?? GRAPPLE_TARGETING_DEFAULTS.landingClearanceHeight;

  requireFinite("Player chest x", input.playerChest.x);
  requireFinite("Player chest y", input.playerChest.y);
  requireFinite("Player chest z", input.playerChest.z);
  const aimMagnitude = Math.hypot(
    requireFinite("Grapple aim x", input.aimWorld.x),
    requireFinite("Grapple aim z", input.aimWorld.z),
  );
  const hasAim = aimMagnitude >= aimDeadzone && aimMagnitude > 0;
  const aimX = hasAim ? input.aimWorld.x / aimMagnitude : 0;
  const aimZ = hasAim ? input.aimWorld.z / aimMagnitude : 0;
  const minimumRangeSquared = minimumRange * minimumRange;
  const coneDot = Math.cos(aimHalfAngleDegrees * Math.PI / 180);

  const evaluations = [...input.anchors]
    .sort((a, b) => {
      const aKey = targetRecordSortKey(a);
      const bKey = targetRecordSortKey(b);
      return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
    })
    .map((anchor): GrappleCandidateEvaluation => {
      const dx = anchor.definition.socket.x - input.playerChest.x;
      const dy = anchor.definition.socket.y - input.playerChest.y;
      const dz = anchor.definition.socket.z - input.playerChest.z;
      const distanceSquared = dx * dx + dy * dy + dz * dz;
      const distance = Math.sqrt(distanceSquared);
      const horizontalDistance = Math.hypot(dx, dz);
      const aimDot = hasAim && horizontalDistance > 0
        ? (dx * aimX + dz * aimZ) / horizontalDistance
        : -1;
      const score: [number, number, number, string] = [
        -Math.round(aimDot * 10_000),
        Math.round(distanceSquared * 100),
        anchor.definition.priority,
        anchor.definition.id,
      ];
      const rejectionReasons: GrappleTargetRejectionReason[] = [];

      if (!hasAim) rejectionReasons.push("no-aim");
      if (!anchor.definition.enabled) rejectionReasons.push("disabled");
      if (!targetFactsAvailable(anchor)) rejectionReasons.push("target-unavailable");
      const maximumRange = Math.min(anchor.definition.maxRange, maximumRangeCap);
      if (distanceSquared < minimumRangeSquared || distance > maximumRange) {
        rejectionReasons.push("out-of-range");
      }
      if (hasAim && (horizontalDistance === 0 || aimDot < coneDot)) {
        rejectionReasons.push("outside-cone");
      }
      if (dy > maximumSocketAbove || dy < -maximumSocketBelow) {
        rejectionReasons.push("vertical-out-of-range");
      }

      const lineOfSight = testGrappleLineOfSight(
        input.playerChest,
        anchor.definition.socket,
        input.occupancy,
        lineOfSightStep,
      );
      if (!lineOfSight.clear) rejectionReasons.push("occluded");
      const landing = testGrappleLandingClearance(
        anchor.definition.landing,
        input.occupancy,
        landingRadius,
        landingClearanceHeight,
      );
      if (!landing.clear) rejectionReasons.push("invalid-landing");

      return freezeEvaluation({
        anchor,
        anchorId: anchor.definition.id,
        eligible: rejectionReasons.length === 0,
        rejectionReasons,
        aimDot,
        distance,
        distanceSquared,
        verticalOffset: dy,
        score,
        lineOfSightSamples: lineOfSight.sampleCount,
        landingClearanceSamples: landing.sampleCount,
      });
    });

  const selected = evaluations
    .filter((evaluation) => evaluation.eligible)
    .sort((a, b) => compareGrappleScores(a.score, b.score))[0] ?? null;
  return Object.freeze({
    failureReason: selected ? "none" : hasAim ? "no-candidate" : "no-aim",
    selected,
    evaluations: Object.freeze(evaluations),
  });
}
