import { MathUtils, OrthographicCamera, Vector3 } from 'three';

export const TALL_LANDMARK_CAMERA = Object.freeze({
  baselineDy: 8,
  fullLiftDistance: 12,
  cutoffDistance: 24,
  liftPerExtraDy: 1.6,
  maxLift: 3.2,
});

/**
 * Reserve vertical headroom only for unusually tall nearby destinations.
 * Gate-scale landmarks (max authored dy <= 8) remain compositionally
 * identical, while taller silhouettes ease into the shared player frame.
 */
export function resolveTallLandmarkCameraLift(maxAuthoredDy: number, distance: number): number {
  if (!Number.isFinite(maxAuthoredDy) || !Number.isFinite(distance) || distance >= TALL_LANDMARK_CAMERA.cutoffDistance) {
    return 0;
  }
  const fullLift = Math.min(
    TALL_LANDMARK_CAMERA.maxLift,
    Math.max(0, maxAuthoredDy - TALL_LANDMARK_CAMERA.baselineDy)
      * TALL_LANDMARK_CAMERA.liftPerExtraDy,
  );
  if (fullLift === 0 || distance <= TALL_LANDMARK_CAMERA.fullLiftDistance) return fullLift;
  const easedDistance = (
    TALL_LANDMARK_CAMERA.cutoffDistance - distance
  ) / (
    TALL_LANDMARK_CAMERA.cutoffDistance - TALL_LANDMARK_CAMERA.fullLiftDistance
  );
  return fullLift * MathUtils.clamp(easedDistance, 0, 1);
}

export interface IsoCameraOptions {
  verticalSpan?: number;
  yawDegrees?: number;
  elevationDegrees?: number;
  distance?: number;
  followSharpness?: number;
}

export class IsoFollowCamera {
  readonly camera: OrthographicCamera;
  readonly focus = new Vector3();

  private readonly desiredFocus = new Vector3();
  private readonly offset = new Vector3();
  private readonly lookAhead = new Vector3();
  private readonly verticalSpan: number;
  private readonly followSharpness: number;
  private aspect = 16 / 9;

  constructor(options: IsoCameraOptions = {}) {
    this.verticalSpan = options.verticalSpan ?? 24;
    this.followSharpness = options.followSharpness ?? 8.5;
    const yaw = MathUtils.degToRad(options.yawDegrees ?? 45);
    const elevation = MathUtils.degToRad(options.elevationDegrees ?? 40);
    const distance = options.distance ?? 31;
    const horizontal = Math.cos(elevation) * distance;
    this.offset.set(
      Math.cos(yaw) * horizontal,
      Math.sin(elevation) * distance,
      Math.sin(yaw) * horizontal,
    );
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0.5, 105);
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width: number, height: number): void {
    this.aspect = Math.max(1, width) / Math.max(1, height);
    const halfHeight = this.verticalSpan / 2;
    const halfWidth = halfHeight * this.aspect;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
  }

  snap(target: Readonly<Vector3>): void {
    this.focus.set(target.x, target.y + 0.9, target.z);
    this.placeCamera();
  }

  update(target: Readonly<Vector3>, velocity: Readonly<Vector3>, deltaSeconds: number): void {
    this.lookAhead.set(velocity.x * 0.42, 0, velocity.z * 0.42).clampLength(0, 2.4);
    this.desiredFocus.set(target.x, target.y + 0.9, target.z).add(this.lookAhead);
    const blend = 1 - Math.exp(-this.followSharpness * Math.min(deltaSeconds, 0.1));
    this.focus.lerp(this.desiredFocus, blend);
    this.placeCamera();
  }

  private placeCamera(): void {
    this.camera.position.copy(this.focus).add(this.offset);
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
  }
}
