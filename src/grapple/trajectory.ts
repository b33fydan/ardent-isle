import type { GrappleVec3 } from "./types.ts";

export const GRAPPLE_TRAJECTORY_DEFAULTS = Object.freeze({
  fixedDeltaSeconds: 1 / 60,
  cableSpeed: 72,
  minimumPullDuration: 0.48,
  maximumPullDuration: 0.88,
  pullDurationBase: 0.34,
  pullDurationPerUnit: 0.045,
  arcHeightBase: 0.35,
  arcHeightPerUnit: 0.12,
  arcHeightMaximum: 1.75,
  maximumSweepStep: 0.2,
  maximumReleaseHorizontalSpeed: 8.5,
  maximumReleaseVerticalSpeed: 18,
});

/** Receipt-facing sample coordinates use one explicit canonical precision. */
export const GRAPPLE_SAMPLE_DECIMAL_PLACES = 12;
const GRAPPLE_SAMPLE_SCALE = 10 ** GRAPPLE_SAMPLE_DECIMAL_PLACES;

export interface LockedCableFlight {
  readonly targetId: string;
  readonly start: GrappleVec3;
  readonly socket: GrappleVec3;
  readonly speed: number;
  readonly distance: number;
  readonly durationSeconds: number;
}

export interface LockedCableFlightInput {
  readonly targetId: string;
  readonly start: GrappleVec3;
  readonly socket: GrappleVec3;
  readonly speed?: number;
}

export interface CableFlightSample {
  readonly targetId: string;
  readonly fixedUpdateIndex: number;
  readonly elapsedSeconds: number;
  readonly progress: number;
  readonly position: GrappleVec3;
  readonly arrived: boolean;
}

export interface GrapplePullTrajectory {
  readonly targetId: string;
  readonly start: GrappleVec3;
  readonly landing: GrappleVec3;
  readonly distance: number;
  readonly durationSeconds: number;
  readonly arcHeight: number;
}

export interface GrapplePullTrajectoryInput {
  readonly targetId: string;
  readonly start: GrappleVec3;
  readonly landing: GrappleVec3;
}

export interface GrapplePullSample {
  readonly targetId: string;
  readonly fixedUpdateIndex: number;
  readonly elapsedSeconds: number;
  readonly normalizedTime: number;
  readonly horizontalProgress: number;
  readonly position: GrappleVec3;
  readonly arrived: boolean;
}

export interface GrappleSweepCollision {
  readonly isBlocked: (position: GrappleVec3) => boolean;
}

export interface GrappleSweepResult {
  readonly clear: boolean;
  readonly samples: readonly GrappleVec3[];
  readonly blockedSampleIndex: number | null;
  readonly blockedPosition: GrappleVec3 | null;
}

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite, received ${value}`);
  return Object.is(value, -0) ? 0 : value;
}

function positive(label: string, value: number): number {
  const normalized = finite(label, value);
  if (normalized <= 0) throw new RangeError(`${label} must be greater than zero`);
  return normalized;
}

function fixedUpdateIndex(value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`fixedUpdateIndex must be a non-negative integer, received ${value}`);
  }
  return value;
}

function cloneVec3(label: string, value: GrappleVec3): GrappleVec3 {
  return Object.freeze({
    x: finite(`${label}.x`, value.x),
    y: finite(`${label}.y`, value.y),
    z: finite(`${label}.z`, value.z),
  });
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function canonicalSampleNumber(value: number): number {
  const rounded = Math.round(value * GRAPPLE_SAMPLE_SCALE) / GRAPPLE_SAMPLE_SCALE;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function sampledVec3(x: number, y: number, z: number): GrappleVec3 {
  return Object.freeze({
    x: canonicalSampleNumber(x),
    y: canonicalSampleNumber(y),
    z: canonicalSampleNumber(z),
  });
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function createLockedCableFlight(input: LockedCableFlightInput): LockedCableFlight {
  if (input.targetId.length === 0) throw new TypeError("Cable targetId must not be empty");
  const start = cloneVec3("Cable start", input.start);
  const socket = cloneVec3("Cable socket", input.socket);
  const speed = positive("Cable speed", input.speed ?? GRAPPLE_TRAJECTORY_DEFAULTS.cableSpeed);
  const distance = Math.hypot(socket.x - start.x, socket.y - start.y, socket.z - start.z);
  return Object.freeze({
    targetId: input.targetId,
    start,
    socket,
    speed,
    distance,
    durationSeconds: distance / speed,
  });
}

export function sampleLockedCableFlight(
  flight: LockedCableFlight,
  updateIndex: number,
  fixedDeltaSeconds: number = GRAPPLE_TRAJECTORY_DEFAULTS.fixedDeltaSeconds,
): CableFlightSample {
  const index = fixedUpdateIndex(updateIndex);
  const delta = positive("Cable fixedDeltaSeconds", fixedDeltaSeconds);
  const elapsedSeconds = index * delta;
  const progress = flight.durationSeconds === 0
    ? 1
    : clamp(elapsedSeconds / flight.durationSeconds, 0, 1);
  return Object.freeze({
    targetId: flight.targetId,
    fixedUpdateIndex: index,
    elapsedSeconds,
    progress,
    position: progress >= 1
      ? flight.socket
      : sampledVec3(
        lerp(flight.start.x, flight.socket.x, progress),
        lerp(flight.start.y, flight.socket.y, progress),
        lerp(flight.start.z, flight.socket.z, progress),
      ),
    arrived: progress >= 1,
  });
}

export function createGrapplePullTrajectory(
  input: GrapplePullTrajectoryInput,
): GrapplePullTrajectory {
  if (input.targetId.length === 0) throw new TypeError("Pull targetId must not be empty");
  const start = cloneVec3("Pull start", input.start);
  const landing = cloneVec3("Pull landing", input.landing);
  const distance = Math.hypot(
    landing.x - start.x,
    landing.y - start.y,
    landing.z - start.z,
  );
  const durationSeconds = clamp(
    GRAPPLE_TRAJECTORY_DEFAULTS.pullDurationBase
      + distance * GRAPPLE_TRAJECTORY_DEFAULTS.pullDurationPerUnit,
    GRAPPLE_TRAJECTORY_DEFAULTS.minimumPullDuration,
    GRAPPLE_TRAJECTORY_DEFAULTS.maximumPullDuration,
  );
  const arcHeight = Math.min(
    GRAPPLE_TRAJECTORY_DEFAULTS.arcHeightMaximum,
    GRAPPLE_TRAJECTORY_DEFAULTS.arcHeightBase
      + distance * GRAPPLE_TRAJECTORY_DEFAULTS.arcHeightPerUnit,
  );
  return Object.freeze({
    targetId: input.targetId,
    start,
    landing,
    distance,
    durationSeconds,
    arcHeight,
  });
}

export function sampleGrapplePull(
  trajectory: GrapplePullTrajectory,
  updateIndex: number,
  fixedDeltaSeconds: number = GRAPPLE_TRAJECTORY_DEFAULTS.fixedDeltaSeconds,
): GrapplePullSample {
  const index = fixedUpdateIndex(updateIndex);
  const delta = positive("Pull fixedDeltaSeconds", fixedDeltaSeconds);
  const elapsedSeconds = index * delta;
  const normalizedTime = clamp(elapsedSeconds / trajectory.durationSeconds, 0, 1);
  const horizontalProgress = 1 - (1 - normalizedTime) ** 2;
  const position = normalizedTime >= 1
    ? trajectory.landing
    : sampledVec3(
      lerp(trajectory.start.x, trajectory.landing.x, horizontalProgress),
      lerp(trajectory.start.y, trajectory.landing.y, horizontalProgress)
        + Math.sin(Math.PI * normalizedTime) * trajectory.arcHeight,
      lerp(trajectory.start.z, trajectory.landing.z, horizontalProgress),
    );
  return Object.freeze({
    targetId: trajectory.targetId,
    fixedUpdateIndex: index,
    elapsedSeconds,
    normalizedTime,
    horizontalProgress,
    position,
    arrived: normalizedTime >= 1,
  });
}

export function sampleGrappleReleaseVelocity(
  trajectory: GrapplePullTrajectory,
  updateIndex: number,
  fixedDeltaSeconds: number = GRAPPLE_TRAJECTORY_DEFAULTS.fixedDeltaSeconds,
  maximumHorizontalSpeed: number = GRAPPLE_TRAJECTORY_DEFAULTS.maximumReleaseHorizontalSpeed,
  maximumVerticalSpeed: number = GRAPPLE_TRAJECTORY_DEFAULTS.maximumReleaseVerticalSpeed,
): GrappleVec3 {
  const index = fixedUpdateIndex(updateIndex);
  const delta = positive("Release fixedDeltaSeconds", fixedDeltaSeconds);
  const horizontalLimit = positive("Release maximumHorizontalSpeed", maximumHorizontalSpeed);
  const verticalLimit = positive("Release maximumVerticalSpeed", maximumVerticalSpeed);
  const u = clamp(index * delta / trajectory.durationSeconds, 0, 1);
  const horizontalProgressPerSecond = 2 * (1 - u) / trajectory.durationSeconds;
  let x = (trajectory.landing.x - trajectory.start.x) * horizontalProgressPerSecond;
  let z = (trajectory.landing.z - trajectory.start.z) * horizontalProgressPerSecond;
  const horizontalSpeed = Math.hypot(x, z);
  if (horizontalSpeed > horizontalLimit) {
    const scale = horizontalLimit / horizontalSpeed;
    x *= scale;
    z *= scale;
  }
  const y = clamp(
    (trajectory.landing.y - trajectory.start.y) * horizontalProgressPerSecond
      + Math.cos(Math.PI * u) * Math.PI * trajectory.arcHeight / trajectory.durationSeconds,
    -verticalLimit,
    verticalLimit,
  );
  return sampledVec3(x, y, z);
}

/** Excludes `from`, includes `to`, and guarantees each segment is <= maximumStep. */
export function sampleGrappleSweep(
  from: GrappleVec3,
  to: GrappleVec3,
  maximumStep: number = GRAPPLE_TRAJECTORY_DEFAULTS.maximumSweepStep,
): readonly GrappleVec3[] {
  const step = positive("Sweep maximumStep", maximumStep);
  const dx = finite("Sweep delta x", to.x - from.x);
  const dy = finite("Sweep delta y", to.y - from.y);
  const dz = finite("Sweep delta z", to.z - from.z);
  const distance = Math.hypot(dx, dy, dz);
  if (distance === 0) return Object.freeze([]);
  const intervals = Math.ceil(distance / step);
  const samples: GrappleVec3[] = [];
  for (let index = 1; index <= intervals; index += 1) {
    const t = index / intervals;
    samples.push(index === intervals
      ? cloneVec3("Sweep target", to)
      : sampledVec3(
        from.x + dx * t,
        from.y + dy * t,
        from.z + dz * t,
      ));
  }
  return Object.freeze(samples);
}

export function sweepGrappleSegment(
  from: GrappleVec3,
  to: GrappleVec3,
  collision: GrappleSweepCollision,
  maximumStep: number = GRAPPLE_TRAJECTORY_DEFAULTS.maximumSweepStep,
): GrappleSweepResult {
  const checked: GrappleVec3[] = [];
  for (const sample of sampleGrappleSweep(from, to, maximumStep)) {
    checked.push(sample);
    if (collision.isBlocked(sample)) {
      return Object.freeze({
        clear: false,
        samples: Object.freeze(checked),
        blockedSampleIndex: checked.length - 1,
        blockedPosition: sample,
      });
    }
  }
  return Object.freeze({
    clear: true,
    samples: Object.freeze(checked),
    blockedSampleIndex: null,
    blockedPosition: null,
  });
}
