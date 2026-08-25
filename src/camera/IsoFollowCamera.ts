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
  yawResponseSharpness?: number;
}

export interface IsoCameraMotionProfile {
  readonly velocityLookAhead: number;
  readonly maximumLookAhead: number;
  readonly followSharpness: number;
}

export type IsoCameraResponse = 'direct' | 'damped';

/**
 * Number of fixed updates used to hand camera ownership back from an action
 * composition to ordinary exploration. The residual is guaranteed to reach
 * zero on the final update rather than leaving an asymptotic follow tail.
 */
export const ACTION_CAMERA_EXIT_SETTLE_UPDATES = 8;

export function resolveIsoCameraMotionProfile(
  reducedMotion: boolean,
  followSharpness: number,
): IsoCameraMotionProfile {
  return Object.freeze(reducedMotion
    ? {
        velocityLookAhead: 0,
        maximumLookAhead: 0,
        followSharpness: Math.min(followSharpness, 5.25),
      }
    : {
        // Slice 2A/2B action composition used this bounded world-space lead.
        // Ordinary exploration deliberately bypasses it in `update`.
        velocityLookAhead: 0.42,
        maximumLookAhead: 2.4,
        followSharpness,
      });
}

export class IsoFollowCamera {
  readonly camera: OrthographicCamera;
  readonly focus = new Vector3();

  private readonly desiredOffset = new Vector3();
  private readonly previousOffset = new Vector3();
  private readonly currentOffset = new Vector3();
  private readonly presentedOffset = new Vector3();
  private readonly desiredFocus = new Vector3();
  private readonly previousFocus = new Vector3();
  private readonly currentFocus = new Vector3();
  private readonly presentedFocus = new Vector3();
  private readonly lastTrackingOrigin = new Vector3();
  private readonly exitResidual = new Vector3();
  private readonly offset = new Vector3();
  private readonly lookAhead = new Vector3();
  private readonly verticalSpan: number;
  private readonly followSharpness: number;
  private readonly yawResponseSharpness: number;
  private readonly baseYawRadians: number;
  private readonly elevationRadians: number;
  private readonly distance: number;
  private motionProfile: IsoCameraMotionProfile;
  private reducedMotion = false;
  private aspect = 16 / 9;
  private previousYawOffsetDegrees = 0;
  private currentYawOffsetDegrees = 0;
  private presentedYawOffsetDegrees = 0;
  private response: IsoCameraResponse = 'direct';
  private presentationSpace: 'player-relative' | 'world-absolute' = 'player-relative';
  private exitSettleUpdate = ACTION_CAMERA_EXIT_SETTLE_UPDATES;

  constructor(options: IsoCameraOptions = {}) {
    this.verticalSpan = options.verticalSpan ?? 24;
    this.followSharpness = options.followSharpness ?? 8.5;
    this.yawResponseSharpness = options.yawResponseSharpness ?? 12;
    this.motionProfile = resolveIsoCameraMotionProfile(false, this.followSharpness);
    this.baseYawRadians = MathUtils.degToRad(options.yawDegrees ?? 45);
    this.elevationRadians = MathUtils.degToRad(options.elevationDegrees ?? 40);
    this.distance = options.distance ?? 31;
    this.resolveCameraOffset(0);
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

  setReducedMotion(reducedMotion: boolean): void {
    if (reducedMotion === this.reducedMotion) return;
    this.reducedMotion = reducedMotion;
    this.motionProfile = resolveIsoCameraMotionProfile(reducedMotion, this.followSharpness);
  }

  snap(target: Readonly<Vector3>, trackingOrigin: Readonly<Vector3> = target): void {
    this.currentOffset.set(
      target.x - trackingOrigin.x,
      target.y - trackingOrigin.y + 0.9,
      target.z - trackingOrigin.z,
    );
    this.previousOffset.copy(this.currentOffset);
    this.presentedOffset.copy(this.currentOffset);
    this.lastTrackingOrigin.copy(trackingOrigin);
    this.currentFocus.copy(trackingOrigin).add(this.currentOffset);
    this.previousFocus.copy(this.currentFocus);
    this.presentedFocus.copy(this.currentFocus);
    this.focus.copy(this.currentFocus);
    this.exitResidual.set(0, 0, 0);
    this.exitSettleUpdate = ACTION_CAMERA_EXIT_SETTLE_UPDATES;
    this.response = 'direct';
    this.presentationSpace = 'player-relative';
    this.placeCamera();
  }

  update(
    target: Readonly<Vector3>,
    trackingOrigin: Readonly<Vector3>,
    velocity: Readonly<Vector3>,
    deltaSeconds: number,
    response: IsoCameraResponse = 'damped',
    yawOffsetDegrees = 0,
  ): void {
    this.previousYawOffsetDegrees = this.currentYawOffsetDegrees;
    this.desiredOffset.set(
      target.x - trackingOrigin.x,
      target.y - trackingOrigin.y + 0.9,
      target.z - trackingOrigin.z,
    );

    if (response === 'damped') {
      this.updateWorldAbsoluteActionFocus(target, trackingOrigin, velocity, deltaSeconds);
    } else {
      this.updatePlayerRelativeExplorationFocus(trackingOrigin);
    }

    const yawBlend = 1 - Math.exp(-this.yawResponseSharpness * Math.min(deltaSeconds, 0.1));
    const safeYawOffset = Number.isFinite(yawOffsetDegrees)
      ? MathUtils.clamp(yawOffsetDegrees, -8, 8)
      : 0;
    this.currentYawOffsetDegrees = MathUtils.lerp(
      this.currentYawOffsetDegrees,
      safeYawOffset,
      yawBlend,
    );
    this.presentedYawOffsetDegrees = this.currentYawOffsetDegrees;
    this.response = response;
    this.lastTrackingOrigin.copy(trackingOrigin);
    this.placeCamera();
  }

  /** Places the camera from the same render interpolation sample as the player. */
  present(trackingOrigin: Readonly<Vector3>, alpha: number): void {
    const boundedAlpha = Number.isFinite(alpha) ? MathUtils.clamp(alpha, 0, 1) : 1;
    if (this.presentationSpace === 'world-absolute') {
      this.presentedFocus.lerpVectors(this.previousFocus, this.currentFocus, boundedAlpha);
      this.focus.copy(this.presentedFocus);
      this.presentedOffset.copy(this.presentedFocus).sub(trackingOrigin);
    } else {
      this.presentedOffset.lerpVectors(this.previousOffset, this.currentOffset, boundedAlpha);
      this.focus.copy(trackingOrigin).add(this.presentedOffset);
      this.presentedFocus.copy(this.focus);
    }
    this.presentedYawOffsetDegrees = MathUtils.lerp(
      this.previousYawOffsetDegrees,
      this.currentYawOffsetDegrees,
      boundedAlpha,
    );
    this.placeCamera();
  }

  getPresentationOffsets(): Readonly<{
    previous: Readonly<{ x: number; y: number; z: number }>;
    current: Readonly<{ x: number; y: number; z: number }>;
    presented: Readonly<{ x: number; y: number; z: number }>;
    yawOffsetDegrees: Readonly<{ previous: number; current: number; presented: number }>;
  }> {
    return Object.freeze({
      previous: freezeVector(this.previousOffset),
      current: freezeVector(this.currentOffset),
      presented: freezeVector(this.presentedOffset),
      yawOffsetDegrees: Object.freeze({
        previous: this.previousYawOffsetDegrees,
        current: this.currentYawOffsetDegrees,
        presented: this.presentedYawOffsetDegrees,
      }),
    });
  }

  private updateWorldAbsoluteActionFocus(
    target: Readonly<Vector3>,
    trackingOrigin: Readonly<Vector3>,
    velocity: Readonly<Vector3>,
    deltaSeconds: number,
  ): void {
    if (this.response === 'damped') {
      this.previousFocus.copy(this.currentFocus);
    } else {
      // Convert the last player-relative fixed sample to world space. At the
      // next render alpha zero this is exactly the prior presented endpoint.
      this.previousFocus.copy(this.lastTrackingOrigin).add(this.currentOffset);
      this.currentFocus.copy(this.previousFocus);
    }

    this.lookAhead
      .set(
        velocity.x * this.motionProfile.velocityLookAhead,
        0,
        velocity.z * this.motionProfile.velocityLookAhead,
      )
      .clampLength(0, this.motionProfile.maximumLookAhead);
    this.desiredFocus.set(target.x, target.y + 0.9, target.z).add(this.lookAhead);
    const blend = 1 - Math.exp(-this.motionProfile.followSharpness * Math.min(deltaSeconds, 0.1));
    this.currentFocus.lerp(this.desiredFocus, blend);

    // Keep the debug offsets truthful even though action composition is
    // authored and damped in absolute world space.
    this.previousOffset.copy(this.previousFocus).sub(this.lastTrackingOrigin);
    this.currentOffset.copy(this.currentFocus).sub(trackingOrigin);
    this.presentedOffset.copy(this.currentOffset);
    this.presentedFocus.copy(this.currentFocus);
    this.focus.copy(this.currentFocus);
    this.presentationSpace = 'world-absolute';
    this.exitSettleUpdate = 0;
  }

  private updatePlayerRelativeExplorationFocus(trackingOrigin: Readonly<Vector3>): void {
    if (this.response === 'damped') {
      // Begin from the exact last action endpoint, expressed relative to the
      // previous player sample. Only the bounded residual decays; player
      // translation and ordinary authored composition remain direct.
      this.previousOffset.copy(this.currentFocus).sub(this.lastTrackingOrigin);
      this.exitResidual.copy(this.previousOffset).sub(this.desiredOffset);
      this.exitSettleUpdate = 1;
    } else {
      this.previousOffset.copy(this.currentOffset);
      if (this.exitSettleUpdate < ACTION_CAMERA_EXIT_SETTLE_UPDATES) {
        this.exitSettleUpdate += 1;
      }
    }

    if (this.exitSettleUpdate < ACTION_CAMERA_EXIT_SETTLE_UPDATES) {
      const progress = this.exitSettleUpdate / ACTION_CAMERA_EXIT_SETTLE_UPDATES;
      const retainedResidual = 1 - smoothstep(progress);
      this.currentOffset.copy(this.desiredOffset).addScaledVector(this.exitResidual, retainedResidual);
    } else {
      this.currentOffset.copy(this.desiredOffset);
      this.exitResidual.set(0, 0, 0);
    }

    this.previousFocus.copy(this.lastTrackingOrigin).add(this.previousOffset);
    this.currentFocus.copy(trackingOrigin).add(this.currentOffset);
    this.presentedOffset.copy(this.currentOffset);
    this.presentedFocus.copy(this.currentFocus);
    this.focus.copy(this.currentFocus);
    this.presentationSpace = 'player-relative';
  }

  private placeCamera(): void {
    this.resolveCameraOffset(this.presentedYawOffsetDegrees);
    this.camera.position.copy(this.focus).add(this.offset);
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
  }

  private resolveCameraOffset(yawOffsetDegrees: number): void {
    const yaw = this.baseYawRadians + MathUtils.degToRad(yawOffsetDegrees);
    const horizontal = Math.cos(this.elevationRadians) * this.distance;
    this.offset.set(
      Math.cos(yaw) * horizontal,
      Math.sin(this.elevationRadians) * this.distance,
      Math.sin(yaw) * horizontal,
    );
  }
}

function freezeVector(value: Readonly<Vector3>): Readonly<{ x: number; y: number; z: number }> {
  return Object.freeze({ x: value.x, y: value.y, z: value.z });
}

function smoothstep(value: number): number {
  const bounded = MathUtils.clamp(value, 0, 1);
  return bounded * bounded * (3 - 2 * bounded);
}
