import type { CameraPoint3 } from './GrappleCameraComposition.ts';

export const CINDER_COURT_CAMERA = Object.freeze({
  target: Object.freeze({ x: -31.5, y: 11.2, z: -27 }),
  targetWeight: 0.5,
  maximumPull: 3.25,
  impactMagnitude: 0.18,
});

export interface CombatCameraCompositionInput {
  readonly player: CameraPoint3;
  readonly active: boolean;
  readonly impactDirection?: Readonly<{ x: number; z: number }> | null;
  readonly impactAmount?: number;
  readonly reducedMotion?: boolean;
}

/**
 * Frames the authored court without changing camera yaw, elevation, or span.
 * This pure presentation output is never available to targeting or collision.
 */
export function resolveCombatCameraAnchor(input: CombatCameraCompositionInput): CameraPoint3 | null {
  if (!input.active) return null;

  const target = CINDER_COURT_CAMERA.target;
  const desiredX = (target.x - input.player.x) * CINDER_COURT_CAMERA.targetWeight;
  const desiredY = (target.y - input.player.y) * CINDER_COURT_CAMERA.targetWeight;
  const desiredZ = (target.z - input.player.z) * CINDER_COURT_CAMERA.targetWeight;
  const desiredLength = Math.hypot(desiredX, desiredY, desiredZ);
  const pullScale = desiredLength > CINDER_COURT_CAMERA.maximumPull
    ? CINDER_COURT_CAMERA.maximumPull / desiredLength
    : 1;

  let impulseX = 0;
  let impulseZ = 0;
  if (!input.reducedMotion && input.impactDirection) {
    const directionLength = Math.hypot(input.impactDirection.x, input.impactDirection.z);
    const amount = clamp01(input.impactAmount ?? 0) * CINDER_COURT_CAMERA.impactMagnitude;
    if (directionLength > 1e-9 && amount > 0) {
      impulseX = (input.impactDirection.x / directionLength) * amount;
      impulseZ = (input.impactDirection.z / directionLength) * amount;
    }
  }

  return Object.freeze({
    x: input.player.x + desiredX * pullScale + impulseX,
    y: input.player.y + desiredY * pullScale,
    z: input.player.z + desiredZ * pullScale + impulseZ,
  });
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}
