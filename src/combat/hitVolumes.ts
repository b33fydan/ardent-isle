import type {
  CombatVec3,
  DirectionalHitVolume,
  PlanarDirection,
} from "./types.ts";

export const PLAYER_STRIKE_VOLUME = Object.freeze({
  forwardReach: 1.1,
  halfWidth: 0.52,
  minY: 0.1,
  maxY: 1.55,
});

export const ENEMY_STRIKE_VOLUME = Object.freeze({
  forwardReach: 1.25,
  halfWidth: 0.6,
  minY: 0.1,
  maxY: 1.6,
});

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite`);
  return value;
}

function point(value: CombatVec3): CombatVec3 {
  return Object.freeze({
    x: finite("Combat point x", value.x),
    y: finite("Combat point y", value.y),
    z: finite("Combat point z", value.z),
  });
}

export function normalizePlanarDirection(value: PlanarDirection): PlanarDirection {
  const x = finite("Combat direction x", value.x);
  const z = finite("Combat direction z", value.z);
  const magnitude = Math.hypot(x, z);
  if (magnitude <= 1e-9) throw new RangeError("Combat direction must be non-zero");
  return Object.freeze({ x: x / magnitude, z: z / magnitude });
}

function createDirectionalHitVolume(
  origin: CombatVec3,
  facing: PlanarDirection,
  dimensions: Readonly<{
    forwardReach: number;
    halfWidth: number;
    minY: number;
    maxY: number;
  }>,
): DirectionalHitVolume {
  return Object.freeze({
    origin: point(origin),
    facing: normalizePlanarDirection(facing),
    forwardReach: dimensions.forwardReach,
    halfWidth: dimensions.halfWidth,
    minY: dimensions.minY,
    maxY: dimensions.maxY,
  });
}

export function createPlayerStrikeHitVolume(
  origin: CombatVec3,
  lockedFacing: PlanarDirection,
): DirectionalHitVolume {
  return createDirectionalHitVolume(origin, lockedFacing, PLAYER_STRIKE_VOLUME);
}

export function createEnemyStrikeHitVolume(
  origin: CombatVec3,
  lockedFacing: PlanarDirection,
): DirectionalHitVolume {
  return createDirectionalHitVolume(origin, lockedFacing, ENEMY_STRIKE_VOLUME);
}

/** Point-vs-locked directional box. Bounds are inclusive for deterministic edges. */
export function containsPointInDirectionalHitVolume(
  volume: DirectionalHitVolume,
  target: CombatVec3,
): boolean {
  const dx = finite("Combat target x", target.x) - volume.origin.x;
  const dy = finite("Combat target y", target.y) - volume.origin.y;
  const dz = finite("Combat target z", target.z) - volume.origin.z;
  const forward = dx * volume.facing.x + dz * volume.facing.z;
  const lateral = -dx * volume.facing.z + dz * volume.facing.x;
  return (
    forward >= 0
    && forward <= volume.forwardReach
    && Math.abs(lateral) <= volume.halfWidth
    && dy >= volume.minY - 1e-9
    && dy <= volume.maxY + 1e-9
  );
}

/**
 * Feet-position helper for two grounded bodies. The target's vertical interval
 * is explicit so callers never infer dimensions from a rendered mesh.
 */
export function intersectsDirectionalHitVolume(
  volume: DirectionalHitVolume,
  targetFeet: CombatVec3,
  targetHeight = 1.6,
): boolean {
  const height = finite("Combat target height", targetHeight);
  if (height < 0) throw new RangeError("Combat target height cannot be negative");
  const relativeFeet = targetFeet.y - volume.origin.y;
  const relativeTop = relativeFeet + height;
  if (relativeTop < volume.minY || relativeFeet > volume.maxY) return false;
  return containsPointInDirectionalHitVolume(
    Object.freeze({ ...volume, minY: relativeFeet, maxY: relativeFeet }),
    targetFeet,
  );
}
