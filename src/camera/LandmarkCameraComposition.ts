import type { CameraPoint3 } from './GrappleCameraComposition.ts';

export const MAJOR_LANDMARK_CAMERA = Object.freeze({
  nearDistance: 5.5,
  peakDistance: 14,
  cutoffDistance: 24,
  nearPull: 2.5,
  maximumPull: 6.2,
});

/**
 * Continuous destination framing for ordinary grounded exploration.
 *
 * The previous `distance - 4` rule could keep the camera anchor stationary
 * while the player walked five world units toward a landmark. This curve is
 * zero at activation, eases to one bounded peak, then returns continuously to
 * zero at the destination center. Its near-side radial slope stays below one,
 * so the camera anchor always advances with the player instead of pinning the
 * view or flipping across the landmark.
 */
export function resolveMajorLandmarkCameraPull(distance: number): number {
  if (!Number.isFinite(distance) || distance >= MAJOR_LANDMARK_CAMERA.cutoffDistance) return 0;
  if (distance <= 0) return 0;
  if (distance <= MAJOR_LANDMARK_CAMERA.nearDistance) {
    return MAJOR_LANDMARK_CAMERA.nearPull * smoothstep(
      distance / MAJOR_LANDMARK_CAMERA.nearDistance,
    );
  }

  if (distance < MAJOR_LANDMARK_CAMERA.peakDistance) {
    const amount = (
      distance - MAJOR_LANDMARK_CAMERA.nearDistance
    ) / (
      MAJOR_LANDMARK_CAMERA.peakDistance - MAJOR_LANDMARK_CAMERA.nearDistance
    );
    return lerp(
      MAJOR_LANDMARK_CAMERA.nearPull,
      MAJOR_LANDMARK_CAMERA.maximumPull,
      smoothstep(amount),
    );
  }

  const amount = (
    MAJOR_LANDMARK_CAMERA.cutoffDistance - distance
  ) / (
    MAJOR_LANDMARK_CAMERA.cutoffDistance - MAJOR_LANDMARK_CAMERA.peakDistance
  );
  return MAJOR_LANDMARK_CAMERA.maximumPull * smoothstep(amount);
}

export function resolveMajorLandmarkCameraAnchor(
  player: CameraPoint3,
  landmark: Readonly<{ x: number; z: number }>,
): CameraPoint3 {
  const dx = landmark.x - player.x;
  const dz = landmark.z - player.z;
  const distance = Math.hypot(dx, dz);
  const pull = resolveMajorLandmarkCameraPull(distance);
  if (pull === 0 || distance <= 1e-9) return freezePoint(player.x, player.y, player.z);
  return freezePoint(
    player.x + (dx / distance) * pull,
    player.y,
    player.z + (dz / distance) * pull,
  );
}

function smoothstep(value: number): number {
  const bounded = Math.max(0, Math.min(1, value));
  return bounded * bounded * (3 - 2 * bounded);
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function freezePoint(x: number, y: number, z: number): CameraPoint3 {
  return Object.freeze({ x, y, z });
}
