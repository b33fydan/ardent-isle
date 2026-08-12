import type { GrappleAnchorRecord, GrappleFailureReason, GrappleOccupancy, GrappleSelection, GrappleVec3 } from '../../grapple/index.ts';
import { compareGrappleScores, createGrapplePullTrajectory, createLockedCableFlight, sampleGrapplePull, sampleGrappleReleaseVelocity, sampleGrappleSweep, sampleLockedCableFlight, selectGrappleAnchor, sweepGrappleSegment, testGrappleLandingClearance } from '../../grapple/index.ts';
import type { PlayerInputSnapshot } from '../Input.ts';
import { ProductionPlayerMotor } from '../DebugPlayerMotor.ts';
import { SafeGroundTracker, type PlainPoint3, type SupportSample } from './SafeGroundTracker.ts';

export type PlayerActionState = 'Grounded' | 'Seeking' | 'Firing' | 'Pulling' | 'Landing' | 'Falling' | 'Recovering';
export type RecoveryTrigger = Extract<GrappleFailureReason, 'none' | 'path-blocked' | 'recovery-volume' | 'fall-timeout'>;
export interface RecoveryPoint { readonly restore: PlainPoint3 }
export interface PlayerActionEnvironment extends GrappleOccupancy {
  readonly getGrappleAnchors: () => readonly GrappleAnchorRecord[];
  readonly sampleSupport: (position: PlainPoint3, radius: number) => SupportSample;
  readonly findRecoveryVolume: (position: PlainPoint3) => RecoveryPoint | null;
  /** Optional evidence sink around only the pure target-selection query. */
  readonly recordTargetQueryMilliseconds?: (milliseconds: number) => void;
}
export interface PlayerActionSnapshot {
  readonly state: PlayerActionState;
  readonly position: PlainPoint3;
  readonly velocity: PlainPoint3;
  readonly facing: Readonly<{ x: number; z: number }>;
  readonly grappleAimWorld: Readonly<{ x: number; z: number }>;
  readonly selection: GrappleSelection;
  readonly lockedTargetId: string | null;
  readonly lockedSocket: GrappleVec3 | null;
  readonly lockedLanding: GrappleVec3 | null;
  readonly cableProgress: number;
  readonly pullProgress: number;
  readonly cableSweepSamples: number;
  readonly playerSweepSamples: number;
  readonly failureReason: GrappleFailureReason;
  readonly recoveryTrigger: RecoveryTrigger;
  readonly safeRecoveryPoint: PlainPoint3;
}

const EMPTY_GRAPPLE_SELECTION: GrappleSelection = Object.freeze({
  failureReason: 'no-aim',
  selected: null,
  evaluations: Object.freeze([]),
});

export type GrappleAttemptTargetFailure = Extract<
  GrappleFailureReason,
  'none' | 'no-aim' | 'no-candidate' | 'occluded' | 'invalid-landing'
>;

/**
 * Resolves attempt-level target failure without changing the coarse selection
 * summary. Only an anchor that passed every intent gate may explain an attempt;
 * this prevents incidental LOS hits on distant anchors from masking
 * `no-candidate` at spawn.
 */
export function resolveGrappleAttemptFailure(
  selection: GrappleSelection,
): GrappleAttemptTargetFailure {
  if (selection.selected !== null) return 'none';
  if (selection.failureReason === 'no-aim') return 'no-aim';

  let bestRelevant: GrappleSelection['evaluations'][number] | null = null;
  for (const evaluation of selection.evaluations) {
    const rejectedByIntentGate = evaluation.rejectionReasons.some((reason) => (
      reason === 'no-aim'
      || reason === 'disabled'
      || reason === 'target-unavailable'
      || reason === 'out-of-range'
      || reason === 'outside-cone'
      || reason === 'vertical-out-of-range'
    ));
    if (rejectedByIntentGate) continue;
    if (
      bestRelevant === null
      || compareGrappleScores(evaluation.score, bestRelevant.score) < 0
    ) {
      bestRelevant = evaluation;
    }
  }

  if (bestRelevant === null) return 'no-candidate';
  if (bestRelevant.rejectionReasons.includes('occluded')) return 'occluded';
  if (bestRelevant.rejectionReasons.includes('invalid-landing')) return 'invalid-landing';
  return 'no-candidate';
}

export class PlayerActionController {
  private stateValue: PlayerActionState = 'Grounded';
  private readonly safeGround: SafeGroundTracker;
  private selectionValue: GrappleSelection = EMPTY_GRAPPLE_SELECTION;
  private stableTargetId: string | null = null;
  private stableTargetUpdates = 0;
  private phaseUpdate = 0;
  private lockedTarget: GrappleAnchorRecord | null = null;
  private cable: ReturnType<typeof createLockedCableFlight> | null = null;
  private pull: ReturnType<typeof createGrapplePullTrajectory> | null = null;
  private pullProgress = 0;
  private cableProgress = 0;
  private cableSweepSamples = 0;
  private playerSweepSamples = 0;
  private failure: GrappleFailureReason = 'none';
  private recoveryTrigger: RecoveryTrigger = 'none';
  private fallingSeconds = 0;
  private lastAppliedPullIndex: number | null = null;
  readonly motor: ProductionPlayerMotor;
  private readonly environment: PlayerActionEnvironment;

  constructor(
    motor: ProductionPlayerMotor,
    environment: PlayerActionEnvironment,
    initialSafePoint: PlainPoint3 = motor.position,
  ) {
    this.motor = motor;
    this.environment = environment;
    this.safeGround = new SafeGroundTracker(initialSafePoint);
  }

  update(input: PlayerInputSnapshot, fixedSeconds: number): PlayerActionSnapshot {
    const aim = input.grappleAimWorld.active ? input.grappleAimWorld : { x: this.motor.facing.x, z: this.motor.facing.y };
    if (input.grapple.forcedRelease !== 'none') this.failure = input.grapple.forcedRelease;

    switch (this.stateValue) {
      case 'Grounded':
        this.motor.updateGrounded(input.move, fixedSeconds);
        this.refreshSelection(aim);
        const support = this.trackSafe();
        if (input.grapple.pressed) { this.failure = 'none'; this.recoveryTrigger = 'none'; this.enter('Seeking'); }
        else if (!support.supported) this.enter('Falling');
        break;
      case 'Seeking':
        this.motor.updateGrounded(input.move, fixedSeconds, 0.6);
        // Seeking movement changes target truth; lock only the post-move winner.
        this.refreshSelection(aim);
        if (input.grapple.released || !input.grapple.held) {
          this.failure = input.grapple.forcedRelease !== 'none'
            ? input.grapple.forcedRelease
            : this.selectionValue.selected === null
              ? resolveGrappleAttemptFailure(this.selectionValue)
              : 'released-before-latch';
          this.enter('Grounded');
          break;
        }
        this.trackCandidate();
        if (this.stableTargetUpdates >= 3 && this.selectionValue.selected) {
          this.lockedTarget = this.selectionValue.selected.anchor;
          this.cable = createLockedCableFlight({ targetId: this.lockedTarget.definition.id, start: point(this.motor.position), socket: this.lockedTarget.definition.socket });
          this.enter('Firing');
        }
        break;
      case 'Firing': {
        this.motor.updateGrounded({ screenX: 0, screenY: 0, active: false }, fixedSeconds, 0, 65);
        if (input.grapple.released || !input.grapple.held) { this.failure = input.grapple.forcedRelease === 'none' ? 'released-before-latch' : input.grapple.forcedRelease; this.enter('Grounded'); break; }
        const lockedFailure = this.revalidateLockedTarget(true);
        if (lockedFailure !== 'none') { this.failure = lockedFailure; this.enter('Grounded'); break; }
        const cableSample = sampleLockedCableFlight(this.cable!, this.phaseUpdate, fixedSeconds);
        this.cableProgress = cableSample.progress;
        const previousCablePosition = sampleLockedCableFlight(
          this.cable!,
          Math.max(0, this.phaseUpdate - 1),
          fixedSeconds,
        ).position;
        const cableSweep = sweepGrappleSegment(previousCablePosition, cableSample.position, {
          isBlocked: (value) => this.environment.isSolidVoxel(
            Math.floor(value.x),
            Math.floor(value.y),
            Math.floor(value.z),
          ),
        });
        this.cableSweepSamples += cableSweep.samples.length;
        if (!cableSweep.clear) { this.failure = 'path-blocked'; this.enter('Grounded'); break; }
        this.phaseUpdate += 1;
        if (cableSample.arrived) {
          this.pull = createGrapplePullTrajectory({ targetId: this.lockedTarget!.definition.id, start: point(this.motor.position), landing: this.lockedTarget!.definition.landing });
          this.enter('Pulling');
        }
        break;
      }
      case 'Pulling': {
        const lockedFailure = this.revalidateLockedTarget(false);
        if (lockedFailure !== 'none') { this.failure = lockedFailure; this.enter('Falling'); break; }
        if (input.grapple.released || !input.grapple.held) {
          const releaseIndex = this.lastAppliedPullIndex ?? 0;
          const velocity = sampleGrappleReleaseVelocity(this.pull!, releaseIndex, fixedSeconds);
          const support = this.environment.sampleSupport(this.motor.position, 0.34);
          // A supported release transfers only the bounded planar derivative.
          // Retaining the arc derivative here would leave stale upward/downward
          // velocity in Grounded and make a later ledge fall start dishonestly.
          const resolvedVelocity = support.supported
            ? { x: velocity.x, y: 0, z: velocity.z }
            : velocity;
          this.motor.writeKinematic(point(this.motor.position), resolvedVelocity);
          this.failure = input.grapple.forcedRelease !== 'none'
            ? input.grapple.forcedRelease
            : support.supported ? 'released-grounded' : 'released-airborne';
          this.enter(support.supported ? 'Grounded' : 'Falling');
          break;
        }
        const sample = sampleGrapplePull(this.pull!, this.phaseUpdate, fixedSeconds);
        const sweep = sweepGrappleSegment(point(this.motor.position), sample.position, {
          isBlocked: (value) => this.playerVolumeBlocked(value),
        });
        this.playerSweepSamples += sweep.samples.length;
        if (!sweep.clear) { this.failure = 'path-blocked'; this.enter('Falling'); break; }
        const velocity = this.phaseUpdate > 0 ? sampleGrappleReleaseVelocity(this.pull!, this.phaseUpdate, fixedSeconds) : { x: 0, y: 0, z: 0 };
        this.motor.writeKinematic(sample.position, velocity);
        this.pullProgress = sample.normalizedTime;
        this.lastAppliedPullIndex = this.phaseUpdate;
        this.phaseUpdate += 1;
        if (sample.arrived) this.enter('Landing');
        break;
      }
      case 'Landing':
        this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= 6) this.enter('Grounded');
        break;
      case 'Falling': {
        const from = point(this.motor.position);
        const falling = this.motor.sampleFalling(fixedSeconds);
        const fallResolution = this.resolveFallSweep(from, falling.position);
        this.fallingSeconds += fixedSeconds;
        if (fallResolution.recovery) {
          this.motor.writeKinematic(fallResolution.position, { x: 0, y: 0, z: 0 });
          this.beginRecovery('recovery-volume');
        } else if (fallResolution.pathBlocked) {
          this.motor.writeKinematic(fallResolution.position, { x: 0, y: 0, z: 0 });
          this.beginRecovery('path-blocked');
        } else if (fallResolution.grounded) {
          this.motor.writeKinematic(fallResolution.position, { x: falling.velocity.x, y: 0, z: falling.velocity.z });
          this.enter('Grounded');
        } else {
          this.motor.writeKinematic(falling.position, falling.velocity);
          if (this.fallingSeconds >= 1.2) this.beginRecovery('fall-timeout');
        }
        break;
      }
      case 'Recovering':
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= 27) {
          this.motor.writeKinematic(this.safeGround.point, { x: 0, y: 0, z: 0 });
          this.enter('Grounded');
        } else {
          this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
        }
        break;
    }
    return this.snapshot(aim);
  }

  get state(): PlayerActionState { return this.stateValue; }
  reset(position: PlainPoint3): void {
    this.motor.spawnAt(position);
    this.stateValue = 'Grounded';
    this.selectionValue = EMPTY_GRAPPLE_SELECTION;
    this.stableTargetId = null;
    this.stableTargetUpdates = 0;
    this.phaseUpdate = 0;
    this.lockedTarget = null;
    this.cable = null;
    this.pull = null;
    this.cableProgress = 0;
    this.pullProgress = 0;
    this.cableSweepSamples = 0;
    this.playerSweepSamples = 0;
    this.failure = 'none';
    this.recoveryTrigger = 'none';
    this.fallingSeconds = 0;
    this.lastAppliedPullIndex = null;
    this.safeGround.reset(position);
  }
  snapshot(aim: Readonly<{ x: number; z: number }> = { x: this.motor.facing.x, z: this.motor.facing.y }): PlayerActionSnapshot {
    return Object.freeze({ state: this.stateValue, position: point(this.motor.position), velocity: point(this.motor.velocity), facing: Object.freeze({ x: this.motor.facing.x, z: this.motor.facing.y }), grappleAimWorld: Object.freeze({ x: aim.x, z: aim.z }), selection: this.selectionValue, lockedTargetId: this.lockedTarget?.definition.id ?? null, lockedSocket: this.lockedTarget?.definition.socket ?? null, lockedLanding: this.lockedTarget?.definition.landing ?? null, cableProgress: this.cableProgress, pullProgress: this.pullProgress, cableSweepSamples: this.cableSweepSamples, playerSweepSamples: this.playerSweepSamples, failureReason: this.failure, recoveryTrigger: this.recoveryTrigger, safeRecoveryPoint: this.safeGround.point });
  }

  private enter(state: PlayerActionState): void {
    this.stateValue = state;
    this.phaseUpdate = 0;
    if (state !== 'Grounded') this.safeGround.resetProgress();
    if (state === 'Seeking') {
      this.failure = 'none';
      this.recoveryTrigger = 'none';
      this.cableProgress = 0;
      this.pullProgress = 0;
      this.cableSweepSamples = 0;
      this.playerSweepSamples = 0;
      this.lastAppliedPullIndex = null;
    }
    if (state !== 'Seeking') {
      this.stableTargetId = null;
      this.stableTargetUpdates = 0;
    }
    if (['Grounded', 'Landing', 'Falling', 'Recovering'].includes(state)) {
      this.selectionValue = EMPTY_GRAPPLE_SELECTION;
    }
    if (state === 'Grounded' || state === 'Falling') this.clearGrapple();
    if (state === 'Falling') this.fallingSeconds = 0;
  }
  private trackCandidate(): void { const id = this.selectionValue.selected?.anchorId ?? null; if (id === null) { this.stableTargetId = null; this.stableTargetUpdates = 0; } else if (id === this.stableTargetId) this.stableTargetUpdates += 1; else { this.stableTargetId = id; this.stableTargetUpdates = 1; } }
  private trackSafe(): SupportSample {
    const support = this.environment.sampleSupport(this.motor.position, 0.34);
    this.safeGround.update(point(this.motor.position), support);
    return support;
  }

  private refreshSelection(aim: Readonly<{ x: number; z: number }>): void {
    const anchors = this.environment.getGrappleAnchors();
    const startedAt = highResolutionNow();
    const selection = selectGrappleAnchor({
      playerChest: { x: this.motor.position.x, y: this.motor.position.y + 1.1, z: this.motor.position.z },
      aimWorld: aim,
      anchors,
      occupancy: this.environment,
    });
    const milliseconds = Math.max(0, highResolutionNow() - startedAt);
    this.environment.recordTargetQueryMilliseconds?.(milliseconds);
    this.selectionValue = selection;
  }

  private revalidateLockedTarget(checkLineOfSight: boolean): GrappleFailureReason {
    const target = this.lockedTarget;
    if (target === null) return 'target-unavailable';
    const current = this.environment.getGrappleAnchors()
      .find((anchor) => anchor.definition.id === target.definition.id);
    if (
      current === undefined
      || current.expectedDigest !== target.expectedDigest
      || current.socketDigest !== target.socketDigest
      || current.landingDigest !== target.landingDigest
      || !current.socketResident
      || !current.landingResident
    ) return 'target-unavailable';
    const landing = testGrappleLandingClearance(current.definition.landing, this.environment);
    if (!landing.clear) return 'invalid-landing';
    if (checkLineOfSight) {
      const flight = createLockedCableFlight({
        targetId: current.definition.id,
        start: point(this.motor.position),
        socket: current.definition.socket,
      });
      const sweep = sweepGrappleSegment(flight.start, flight.socket, {
        isBlocked: (value) => this.environment.isSolidVoxel(
          Math.floor(value.x), Math.floor(value.y), Math.floor(value.z),
        ),
      });
      if (!sweep.clear) return 'occluded';
    }
    return 'none';
  }

  private playerVolumeBlocked(center: GrappleVec3): boolean {
    const radius = 0.34;
    for (const y of [0.05, 0.9, 1.75]) {
      for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]] as const) {
        if (this.environment.isSolidVoxel(
          Math.floor(center.x + dx),
          Math.floor(center.y + y),
          Math.floor(center.z + dz),
        )) return true;
      }
    }
    return false;
  }

  private resolveFallSweep(from: GrappleVec3, to: GrappleVec3): {
    readonly grounded: boolean;
    readonly recovery: boolean;
    readonly pathBlocked: boolean;
    readonly position: GrappleVec3;
  } {
    let lastClearPosition = from;
    for (const sample of sampleGrappleSweep(from, to)) {
      this.playerSweepSamples += 1;
      if (this.environment.findRecoveryVolume(sample) !== null) {
        return Object.freeze({
          grounded: false,
          recovery: true,
          pathBlocked: false,
          position: sample,
        });
      }
      const support = this.environment.sampleSupport(sample, 0.34);
      if (support.clear && from.y >= support.groundY && sample.y <= support.groundY) {
        const landedPosition = point({ x: sample.x, y: support.groundY, z: sample.z });
        const landedSupport = this.environment.sampleSupport(landedPosition, 0.34);
        if (!landedSupport.supported || !landedSupport.clear) continue;
        return Object.freeze({
          grounded: true,
          recovery: false,
          pathBlocked: false,
          position: landedPosition,
        });
      }
      if (this.playerVolumeBlocked(sample)) {
        return Object.freeze({
          grounded: false,
          recovery: false,
          pathBlocked: true,
          position: lastClearPosition,
        });
      }
      lastClearPosition = sample;
    }
    return Object.freeze({
      grounded: false,
      recovery: false,
      pathBlocked: false,
      position: to,
    });
  }

  private beginRecovery(trigger: Exclude<RecoveryTrigger, 'none'>): void {
    this.recoveryTrigger = trigger;
    if (this.failure === 'none') this.failure = trigger;
    this.clearGrapple();
    this.enter('Recovering');
  }

  private clearGrapple(): void {
    this.lockedTarget = null;
    this.cable = null;
    this.pull = null;
    this.cableProgress = 0;
    this.pullProgress = 0;
    this.lastAppliedPullIndex = null;
  }
}

function point(value: Readonly<{ x: number; y: number; z: number }>): GrappleVec3 { return Object.freeze({ x: value.x, y: value.y, z: value.z }); }

function highResolutionNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}
