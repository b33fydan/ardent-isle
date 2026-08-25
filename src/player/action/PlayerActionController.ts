import type { GrappleAnchorRecord, GrappleFailureReason, GrappleOccupancy, GrappleSelection, GrappleVec3 } from '../../grapple/index.ts';
import { compareGrappleScores, createGrapplePullTrajectory, createLockedCableFlight, sampleGrapplePull, sampleGrappleReleaseVelocity, sampleGrappleSweep, sampleLockedCableFlight, selectGrappleAnchor, sweepGrappleSegment, testGrappleLandingClearance } from '../../grapple/index.ts';
import {
  arbitrateGrappleTarget,
  createLockedCombatCable,
  evaluateCombatSocketTarget,
  revalidateLockedCombatCable,
  type ActionGrappleTarget,
  type CombatSocketEvaluation,
  type LockedCombatCable,
} from '../../combat/combatSocketTargeting.ts';
import { resolveEnemyContactThreat } from '../../combat/GroundedEncounterController.ts';
import type {
  CombatThreatSnapshot,
  PlayerCombatIntent,
  PlanarDirection,
} from '../../combat/types.ts';
import type { PlayerInputSnapshot } from '../Input.ts';
import { ProductionPlayerMotor } from '../DebugPlayerMotor.ts';
import { FIRST_NIGHT_DEFINITION } from '../../world/archiveFirstNight.ts';
import { SafeGroundTracker, type PlainPoint3, type SupportSample } from './SafeGroundTracker.ts';

export type PlayerActionState =
  | 'Grounded'
  | 'Seeking'
  | 'Firing'
  | 'Pulling'
  | 'Landing'
  | 'Falling'
  | 'Recovering'
  | 'AttackWindup'
  | 'AttackActive'
  | 'AttackRecovery'
  | 'Dodging'
  | 'Hitstun';
export type RecoveryTrigger = Extract<GrappleFailureReason, 'none' | 'path-blocked' | 'recovery-volume' | 'fall-timeout'>;
export interface RecoveryPoint { readonly restore: PlainPoint3 }
export interface PlayerActionEnvironment extends GrappleOccupancy {
  readonly getGrappleAnchors: () => readonly GrappleAnchorRecord[];
  readonly sampleSupport: (position: PlainPoint3, radius: number) => SupportSample;
  readonly findRecoveryVolume: (position: PlainPoint3) => RecoveryPoint | null;
  /** Optional evidence sink around only the pure target-selection query. */
  readonly recordTargetQueryMilliseconds?: (milliseconds: number) => void;
}

export interface RestoreHealthCommand {
  readonly kind: 'restore-health';
  readonly fixedUpdate: number;
  readonly sourceId: string;
  readonly sourceDigest: string;
}

/** Compatibility alias for callers that prefer the player-authority prefix. */
export type RestorePlayerHealthCommand = RestoreHealthCommand;

/** Selected encounter truth for one two-phase combat fixed update. */
export interface EncounterCombatFrame {
  /** Optional only for the accepted Slice 2B call sites during Slice 3A wiring. */
  readonly kind?: 'encounter';
  readonly threat: CombatThreatSnapshot;
  readonly courtResetPoint: PlainPoint3;
  readonly restoreHealth?: RestoreHealthCommand | null;
}

/** Canonical action frame while the exact-two coordinator selects no encounter. */
export interface InertCombatFrame {
  readonly kind: 'inert';
  readonly fixedUpdate: number;
}

export type CombatFrame = EncounterCombatFrame | InertCombatFrame;

export interface PlayerHealthRestoredEvent {
  readonly kind: 'health-restored';
  readonly fixedUpdate: number;
  readonly sourceId: string;
  readonly sourceDigest: string;
  readonly healthBefore: number;
  readonly healthAfter: 3;
}

export interface PlayerActionSnapshot {
  readonly state: PlayerActionState;
  readonly position: PlainPoint3;
  readonly velocity: PlainPoint3;
  readonly facing: Readonly<{ x: number; z: number }>;
  readonly grappleAimWorld: Readonly<{ x: number; z: number }>;
  readonly selection: GrappleSelection;
  readonly lockedTargetId: string | null;
  readonly lockedTargetKind: ActionGrappleTarget['kind'] | null;
  readonly lockedTargetDigest: string | null;
  readonly lockedSocket: GrappleVec3 | null;
  readonly lockedLanding: GrappleVec3 | null;
  readonly combatSelection: CombatSocketEvaluation;
  readonly cableProgress: number;
  readonly pullProgress: number;
  readonly cableSweepSamples: number;
  readonly playerSweepSamples: number;
  readonly failureReason: GrappleFailureReason;
  readonly recoveryTrigger: RecoveryTrigger;
  readonly safeRecoveryPoint: PlainPoint3;
  readonly health: number;
  readonly maxHealth: 3;
  readonly combatPhaseUpdate: number | null;
  readonly combatIntents: readonly PlayerCombatIntent[];
  readonly primaryBufferUpdates: number;
  readonly dodgeBufferUpdates: number;
  readonly attackSequenceId: number | null;
  readonly attackStepIndex: 1 | 2 | null;
  readonly attackLockedFacing: PlanarDirection | null;
  readonly attackChainQueued: boolean;
  readonly dodgeDirection: PlanarDirection | null;
  readonly dodgeInvulnerable: boolean;
  readonly hitstunSourceId: string | null;
  readonly hitstunSequenceId: number | null;
  readonly combatRecoveryActive: boolean;
  readonly healthRestored: PlayerHealthRestoredEvent | null;
}

const EMPTY_GRAPPLE_SELECTION: GrappleSelection = Object.freeze({
  failureReason: 'no-aim',
  selected: null,
  evaluations: Object.freeze([]),
});

const EMPTY_COMBAT_SELECTION: CombatSocketEvaluation = Object.freeze({
  definition: null,
  targetId: null,
  targetDigest: null,
  eligible: false,
  rejectionReasons: Object.freeze(['no-window' as const]),
  score: null,
  diagnostics: null,
});

const DIGITAL_BUFFER_UPDATES = 3;
const PLAYER_MAX_HEALTH = 3;
const PLAYER_RADIUS = 0.34;
const ATTACK_TIMING = Object.freeze({
  1: Object.freeze({ windup: 5, active: 4, recovery: 8 }),
  2: Object.freeze({ windup: 4, active: 4, recovery: 10 }),
});
const DODGE_TOTAL_UPDATES = 20;
const HITSTUN_TOTAL_UPDATES = 18;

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
  private combatSelectionValue: CombatSocketEvaluation = EMPTY_COMBAT_SELECTION;
  private candidateTarget: ActionGrappleTarget | null = null;
  private stableTargetKey: string | null = null;
  private stableTargetUpdates = 0;
  private phaseUpdate = 0;
  private lockedTarget: ActionGrappleTarget | null = null;
  private lockedCombatCable: LockedCombatCable | null = null;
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
  private playerHealth = 3;
  private primaryBufferUpdates = 0;
  private dodgeBufferUpdates = 0;
  /** Number of fixed updates already processed in the current combat state. */
  private combatUpdatesProcessed = 0;
  private lastCombatUpdate: number | null = null;
  private attackSequenceCounter = 0;
  private attackSequenceId: number | null = null;
  private attackStepIndex: 1 | 2 | null = null;
  private attackLockedFacing: PlanarDirection | null = null;
  private attackChainQueued = false;
  private dodgeDirection: PlanarDirection | null = null;
  private hitstunDirection: PlanarDirection | null = null;
  private hitstunSourceId: string | null = null;
  private hitstunSequenceId: number | null = null;
  private combatRecoveryActive = false;
  private combatRecoveryPoint: PlainPoint3 | null = null;
  private grappleAttemptCounter = 0;
  private activeGrappleAttemptId: number | null = null;
  private firstNightHealthRestoreConsumed = false;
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

  update(
    input: PlayerInputSnapshot,
    fixedSeconds: number,
    combatFrame?: CombatFrame,
  ): PlayerActionSnapshot {
    if (combatFrame === undefined) return this.updateSlice2A(input, fixedSeconds);
    return this.updateCombat(input, fixedSeconds, combatFrame);
  }

  /** Kept as a closed compatibility path for every accepted Slice 2A update. */
  private updateSlice2A(input: PlayerInputSnapshot, fixedSeconds: number): PlayerActionSnapshot {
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
            : this.candidateTarget === null
              ? resolveGrappleAttemptFailure(this.selectionValue)
              : 'released-before-latch';
          this.enter('Grounded');
          break;
        }
        this.trackCandidate();
        if (this.stableTargetUpdates >= 3 && this.candidateTarget?.kind === 'fixed-anchor') {
          this.lockCandidateTarget();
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
          const target = this.lockedTarget;
          if (target?.kind !== 'fixed-anchor') throw new Error('Traversal cable requires a fixed anchor');
          this.pull = createGrapplePullTrajectory({ targetId: target.record.definition.id, start: point(this.motor.position), landing: target.record.definition.landing });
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

  private updateCombat(
    input: PlayerInputSnapshot,
    fixedSeconds: number,
    combatFrame: CombatFrame,
  ): PlayerActionSnapshot {
    if (!Number.isFinite(fixedSeconds) || fixedSeconds <= 0) {
      throw new RangeError('Combat fixedSeconds must be finite and positive');
    }
    const encounterFrame = combatFrame.kind === 'inert' ? null : combatFrame;
    const fixedUpdate = combatFrame.kind === 'inert'
      ? combatFrame.fixedUpdate
      : combatFrame.threat.fixedUpdate;
    if (!Number.isSafeInteger(fixedUpdate) || fixedUpdate < 0) {
      throw new RangeError('CombatFrame fixedUpdate must be a nonnegative safe integer');
    }
    if (this.lastCombatUpdate !== null && fixedUpdate <= this.lastCombatUpdate) {
      throw new RangeError('CombatFrame fixedUpdate must advance monotonically');
    }
    this.lastCombatUpdate = fixedUpdate;
    this.captureCombatEdges(input);
    const healthRestored = encounterFrame === null
      ? null
      : this.consumeRestoreHealth(encounterFrame, fixedUpdate);

    const aim = input.grappleAimWorld.active
      ? input.grappleAimWorld
      : { x: this.motor.facing.x, z: this.motor.facing.y };
    const intents: PlayerCombatIntent[] = [];
    if (input.grapple.forcedRelease !== 'none') this.failure = input.grapple.forcedRelease;

    // The planned Active-update-2 contact resolves before every outgoing action.
    if (encounterFrame !== null && encounterFrame.threat.enemyContact !== null) {
      const contact = resolveEnemyContactThreat(
        encounterFrame.threat,
        point(this.motor.position),
        this.isDodgeInvulnerableForContact(),
        this.playerHealth,
      );
      intents.push(contact);
      if (contact.outcome === 'hit') {
        this.playerHealth = contact.healthAfter;
        this.primaryBufferUpdates = 0;
        this.dodgeBufferUpdates = 0;
        this.clearCombatActionTruth();
        this.clearGrapple();
        this.selectionValue = EMPTY_GRAPPLE_SELECTION;
        if (this.playerHealth === 0) {
          this.beginCombatRecovery(encounterFrame.courtResetPoint);
          this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
        } else {
          this.beginHitstun(encounterFrame.threat);
          this.runHitstunUpdate(fixedSeconds);
        }
        this.ageCombatBuffers();
        return this.snapshot(aim, intents, healthRestored);
      }
    }

    if (this.stateValue === 'AttackActive' || this.stateValue === 'AttackRecovery') {
      this.captureAttackChainPress(input);
    }
    if (encounterFrame?.threat.hitstopActive && this.combatHitstopFreezesCurrentState()) {
      this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
      this.ageCombatBuffers();
      return this.snapshot(aim, intents, healthRestored);
    }

    // Existing traversal/fall/ordinary recovery remains the accepted Slice 2A path.
    if (
      this.stateValue === 'Pulling'
      || this.stateValue === 'Landing'
      || this.stateValue === 'Falling'
      || (this.stateValue === 'Recovering' && !this.combatRecoveryActive)
    ) {
      this.updateSlice2A(input, fixedSeconds);
      this.ageCombatBuffers();
      return this.snapshot(aim, intents, healthRestored);
    }

    switch (this.stateValue) {
      case 'Grounded':
        this.runCombatGroundedUpdate(input, fixedSeconds, aim, encounterFrame?.threat);
        break;
      case 'Seeking':
        this.runCombatSeekingUpdate(input, fixedSeconds, aim, encounterFrame?.threat);
        break;
      case 'Firing':
        this.runCombatFiringUpdate(
          input,
          fixedSeconds,
          fixedUpdate,
          encounterFrame?.threat,
          intents,
        );
        break;
      case 'AttackWindup':
        this.captureAttackChainPress(input);
        this.runAttackWindupUpdate(input, fixedSeconds);
        break;
      case 'AttackActive':
        this.captureAttackChainPress(input);
        this.runAttackActiveUpdate(fixedSeconds, fixedUpdate, encounterFrame, intents);
        break;
      case 'AttackRecovery':
        this.captureAttackChainPress(input);
        this.runAttackRecoveryUpdate(input, fixedSeconds);
        break;
      case 'Dodging':
        this.runDodgeUpdate(fixedSeconds);
        break;
      case 'Hitstun':
        this.runHitstunUpdate(fixedSeconds);
        break;
      case 'Recovering':
        this.runCombatRecoveryUpdate(fixedUpdate, intents, encounterFrame !== null);
        break;
    }

    this.ageCombatBuffers();
    return this.snapshot(aim, intents, healthRestored);
  }

  private consumeRestoreHealth(
    frame: EncounterCombatFrame,
    fixedUpdate: number,
  ): PlayerHealthRestoredEvent | null {
    const command = frame.restoreHealth ?? null;
    if (command === null) return null;
    if (command.kind !== 'restore-health') {
      throw new TypeError('Player health command kind must be restore-health');
    }
    if (!Number.isSafeInteger(command.fixedUpdate) || command.fixedUpdate < 0) {
      throw new RangeError('restore-health fixedUpdate must be a nonnegative safe integer');
    }
    if (command.fixedUpdate !== fixedUpdate) {
      throw new RangeError('restore-health fixedUpdate must match its encounter frame');
    }
    if (command.sourceId !== FIRST_NIGHT_DEFINITION.id) {
      throw new Error('restore-health sourceId must be the canonical First Night encounter');
    }
    if (command.sourceDigest !== FIRST_NIGHT_DEFINITION.digest) {
      throw new Error('restore-health sourceDigest must match the canonical First Night definition');
    }
    if (
      frame.threat.encounterId !== command.sourceId
      || frame.threat.definitionDigest !== command.sourceDigest
    ) {
      throw new Error('restore-health source must match the selected encounter frame');
    }
    if (this.stateValue !== 'Grounded' || this.firstNightHealthRestoreConsumed) return null;

    const healthBefore = this.playerHealth;
    this.playerHealth = PLAYER_MAX_HEALTH;
    this.firstNightHealthRestoreConsumed = true;
    return Object.freeze({
      kind: 'health-restored',
      fixedUpdate,
      sourceId: command.sourceId,
      sourceDigest: command.sourceDigest,
      healthBefore,
      healthAfter: PLAYER_MAX_HEALTH as 3,
    });
  }

  private runCombatGroundedUpdate(
    input: PlayerInputSnapshot,
    fixedSeconds: number,
    aim: Readonly<{ x: number; z: number }>,
    threat?: CombatThreatSnapshot,
  ): void {
    const hasBufferedCombatAction = this.dodgeBufferUpdates > 0 || this.primaryBufferUpdates > 0;
    const hasFreshAction = hasBufferedCombatAction || input.grapple.pressed;
    if (hasFreshAction) {
      const support = this.environment.sampleSupport(this.motor.position, PLAYER_RADIUS);
      const recovery = support.inRecovery || this.environment.findRecoveryVolume(this.motor.position) !== null;
      if (recovery) {
        this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
        this.beginRecovery('recovery-volume');
        return;
      }
      if (!support.supported || !support.clear) {
        this.motor.writeKinematic(point(this.motor.position), point(this.motor.velocity));
        this.enter('Falling');
        return;
      }
    }

    if (this.dodgeBufferUpdates > 0) {
      this.dodgeBufferUpdates = 0;
      this.beginDodge(input);
      this.runDodgeUpdate(fixedSeconds);
      return;
    }
    if (this.primaryBufferUpdates > 0) {
      this.primaryBufferUpdates = 0;
      this.beginAttack(1);
      this.runAttackWindupUpdate(input, fixedSeconds);
      return;
    }

    // Grapple press and ordinary movement share the accepted post-move query.
    this.motor.updateGrounded(input.move, fixedSeconds);
    this.refreshSelection(aim, threat);
    const support = this.trackSafe();
    if (support.inRecovery || this.environment.findRecoveryVolume(this.motor.position) !== null) {
      this.beginRecovery('recovery-volume');
    } else if (!support.supported) {
      this.enter('Falling');
    } else if (input.grapple.pressed) {
      this.failure = 'none';
      this.recoveryTrigger = 'none';
      this.enter('Seeking');
    }
  }

  private runCombatSeekingUpdate(
    input: PlayerInputSnapshot,
    fixedSeconds: number,
    aim: Readonly<{ x: number; z: number }>,
    threat?: CombatThreatSnapshot,
  ): void {
    this.motor.updateGrounded(input.move, fixedSeconds, 0.6);
    this.refreshSelection(aim, threat);
    if (input.grapple.released || !input.grapple.held) {
      this.failure = input.grapple.forcedRelease !== 'none'
        ? input.grapple.forcedRelease
        : this.candidateTarget === null
          ? this.resolveCombinedAttemptFailure()
          : 'released-before-latch';
      this.enter('Grounded');
      return;
    }
    this.trackCandidate();
    if (this.stableTargetUpdates >= 3 && this.candidateTarget !== null) {
      this.lockCandidateTarget();
      this.enter('Firing');
    }
  }

  private runCombatFiringUpdate(
    input: PlayerInputSnapshot,
    fixedSeconds: number,
    fixedUpdate: number,
    threat: CombatThreatSnapshot | undefined,
    intents: PlayerCombatIntent[],
  ): void {
    this.motor.updateGrounded({ screenX: 0, screenY: 0, active: false }, fixedSeconds, 0, 65);
    if (input.grapple.released || !input.grapple.held) {
      this.failure = input.grapple.forcedRelease === 'none'
        ? 'released-before-latch'
        : input.grapple.forcedRelease;
      this.enter('Grounded');
      return;
    }
    const lockedFailure = this.revalidateLockedTarget(true, threat);
    if (lockedFailure !== 'none') {
      this.failure = lockedFailure;
      this.enter('Grounded');
      return;
    }
    const cable = this.cable;
    if (cable === null) throw new Error('Firing requires one immutable cable');
    const cableSample = sampleLockedCableFlight(cable, this.phaseUpdate, fixedSeconds);
    this.cableProgress = cableSample.progress;
    const previousCablePosition = sampleLockedCableFlight(
      cable,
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
    if (!cableSweep.clear) {
      this.failure = 'path-blocked';
      this.enter('Grounded');
      return;
    }
    this.phaseUpdate += 1;
    if (!cableSample.arrived) return;

    const target = this.lockedTarget;
    if (target?.kind === 'fixed-combat-socket') {
      const attemptId = this.activeGrappleAttemptId;
      if (attemptId === null) throw new Error('Combat cable arrival requires an active attempt');
      intents.push(Object.freeze({
        kind: 'grapple-interrupt' as const,
        fixedUpdate,
        attemptId,
        targetId: target.definition.id,
        targetDigest: target.definition.digest,
      }));
      this.failure = 'none';
      this.recoveryTrigger = 'none';
      this.enter('Grounded');
      return;
    }
    if (target?.kind !== 'fixed-anchor') throw new Error('Traversal arrival requires a fixed anchor');
    this.pull = createGrapplePullTrajectory({
      targetId: target.record.definition.id,
      start: point(this.motor.position),
      landing: target.record.definition.landing,
    });
    this.enter('Pulling');
  }

  private runAttackWindupUpdate(input: PlayerInputSnapshot, fixedSeconds: number): void {
    const step = this.requireAttackStep();
    const timing = ATTACK_TIMING[step];
    this.motor.updateGrounded(input.move, fixedSeconds, 0.35);
    this.combatUpdatesProcessed += 1;
    if (!this.environment.sampleSupport(this.motor.position, PLAYER_RADIUS).supported) {
      this.clearCombatActionTruth();
      this.enter('Falling');
      return;
    }
    if (this.combatUpdatesProcessed >= timing.windup) this.enterCombatState('AttackActive');
  }

  private runAttackActiveUpdate(
    fixedSeconds: number,
    fixedUpdate: number,
    combatFrame: EncounterCombatFrame | null,
    intents: PlayerCombatIntent[],
  ): void {
    const step = this.requireAttackStep();
    const timing = ATTACK_TIMING[step];
    this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
    if (
      this.combatUpdatesProcessed === 0
      && combatFrame?.threat.resident
      && this.attackSequenceId !== null
      && this.attackLockedFacing !== null
    ) {
      intents.push(Object.freeze({
        kind: 'player-strike' as const,
        fixedUpdate,
        sequenceId: this.attackSequenceId,
        stepIndex: step,
        origin: point(this.motor.position),
        lockedFacing: Object.freeze({ ...this.attackLockedFacing }),
      }));
    }
    this.combatUpdatesProcessed += 1;
    if (!this.environment.sampleSupport(this.motor.position, PLAYER_RADIUS).supported) {
      this.clearCombatActionTruth();
      this.enter('Falling');
      return;
    }
    if (this.combatUpdatesProcessed >= timing.active) this.enterCombatState('AttackRecovery');
    void fixedSeconds;
  }

  private runAttackRecoveryUpdate(input: PlayerInputSnapshot, fixedSeconds: number): void {
    const step = this.requireAttackStep();
    const timing = ATTACK_TIMING[step];
    this.motor.updateGrounded(input.move, fixedSeconds, 0.2);
    this.combatUpdatesProcessed += 1;
    if (!this.environment.sampleSupport(this.motor.position, PLAYER_RADIUS).supported) {
      this.clearCombatActionTruth();
      this.enter('Falling');
      return;
    }
    if (this.combatUpdatesProcessed < timing.recovery) return;
    if (step === 1 && this.attackChainQueued) {
      this.beginAttack(2);
      return;
    }
    this.clearCombatActionTruth();
    this.enterCombatState('Grounded');
  }

  private runDodgeUpdate(fixedSeconds: number): void {
    if (this.dodgeDirection === null) throw new Error('Dodging requires a locked direction');
    const update = this.combatUpdatesProcessed;
    const distance = update <= 1 ? 0.16 : update <= 9 ? 0.22 : update <= 13 ? 0.1 : 0;
    this.applyCombatDisplacement(this.dodgeDirection, distance, fixedSeconds);
    this.combatUpdatesProcessed += 1;
    if (this.combatUpdatesProcessed < DODGE_TOTAL_UPDATES) return;
    this.dodgeDirection = null;
    this.enterCombatState('Grounded');
  }

  private runHitstunUpdate(fixedSeconds: number): void {
    if (this.hitstunDirection === null) throw new Error('Hitstun requires a locked direction');
    const update = this.combatUpdatesProcessed;
    const distance = update <= 4 ? 0.18 : update <= 7 ? 0.1 : 0;
    this.applyCombatDisplacement(this.hitstunDirection, distance, fixedSeconds);
    this.combatUpdatesProcessed += 1;
    if (this.combatUpdatesProcessed < HITSTUN_TOTAL_UPDATES) return;
    this.hitstunDirection = null;
    this.hitstunSourceId = null;
    this.hitstunSequenceId = null;
    this.enterCombatState('Grounded');
  }

  private runCombatRecoveryUpdate(
    fixedUpdate: number,
    intents: PlayerCombatIntent[],
    emitEncounterIntent: boolean,
  ): void {
    if (!this.combatRecoveryActive || this.combatRecoveryPoint === null) {
      throw new Error('Combat recovery update requires a court reset point');
    }
    if (this.combatUpdatesProcessed >= 26) {
      this.motor.writeKinematic(this.combatRecoveryPoint, { x: 0, y: 0, z: 0 });
      this.safeGround.reset(this.combatRecoveryPoint);
      this.playerHealth = PLAYER_MAX_HEALTH;
      if (emitEncounterIntent) {
        intents.push(Object.freeze({ kind: 'player-zero-health-reset' as const, fixedUpdate }));
      }
      this.combatRecoveryActive = false;
      this.combatRecoveryPoint = null;
      this.enterCombatState('Grounded');
      return;
    }
    this.motor.writeKinematic(point(this.motor.position), { x: 0, y: 0, z: 0 });
    this.combatUpdatesProcessed += 1;
  }

  get state(): PlayerActionState { return this.stateValue; }
  reset(position: PlainPoint3): void {
    this.motor.spawnAt(position);
    this.stateValue = 'Grounded';
    this.selectionValue = EMPTY_GRAPPLE_SELECTION;
    this.combatSelectionValue = EMPTY_COMBAT_SELECTION;
    this.candidateTarget = null;
    this.stableTargetKey = null;
    this.stableTargetUpdates = 0;
    this.phaseUpdate = 0;
    this.lockedTarget = null;
    this.lockedCombatCable = null;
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
    this.playerHealth = PLAYER_MAX_HEALTH;
    this.primaryBufferUpdates = 0;
    this.dodgeBufferUpdates = 0;
    this.combatUpdatesProcessed = 0;
    this.lastCombatUpdate = null;
    this.attackSequenceCounter = 0;
    this.clearCombatActionTruth();
    this.combatRecoveryActive = false;
    this.combatRecoveryPoint = null;
    this.activeGrappleAttemptId = null;
    this.firstNightHealthRestoreConsumed = false;
    this.safeGround.reset(position);
  }
  snapshot(
    aim: Readonly<{ x: number; z: number }> = { x: this.motor.facing.x, z: this.motor.facing.y },
    combatIntents: readonly PlayerCombatIntent[] = Object.freeze([]),
    healthRestored: PlayerHealthRestoredEvent | null = null,
  ): PlayerActionSnapshot {
    const combatState = isCombatActionState(this.stateValue)
      || (this.stateValue === 'Recovering' && this.combatRecoveryActive);
    const lastProcessedUpdate = combatState && this.combatUpdatesProcessed > 0
      ? this.combatUpdatesProcessed - 1
      : combatState ? 0 : null;
    const dodgeInvulnerable = this.stateValue === 'Dodging'
      && lastProcessedUpdate !== null
      && lastProcessedUpdate >= 2
      && lastProcessedUpdate <= 9;
    const lockedTargetId = this.lockedTarget === null
      ? null
      : this.lockedTarget.kind === 'fixed-anchor'
        ? this.lockedTarget.record.definition.id
        : this.lockedTarget.definition.id;
    const lockedTargetDigest = this.lockedTarget === null
      ? null
      : this.lockedTarget.kind === 'fixed-anchor'
        ? this.lockedTarget.record.expectedDigest
        : this.lockedTarget.definition.digest;
    const lockedSocket = this.lockedTarget === null
      ? null
      : this.lockedTarget.kind === 'fixed-anchor'
        ? this.lockedTarget.record.definition.socket
        : this.lockedTarget.definition.socket;
    const lockedLanding = this.lockedTarget?.kind === 'fixed-anchor'
      ? this.lockedTarget.record.definition.landing
      : null;
    return Object.freeze({
      state: this.stateValue,
      position: point(this.motor.position),
      velocity: point(this.motor.velocity),
      facing: Object.freeze({ x: this.motor.facing.x, z: this.motor.facing.y }),
      grappleAimWorld: Object.freeze({ x: aim.x, z: aim.z }),
      selection: this.selectionValue,
      combatSelection: this.combatSelectionValue,
      lockedTargetId,
      lockedTargetKind: this.lockedTarget?.kind ?? null,
      lockedTargetDigest,
      lockedSocket,
      lockedLanding,
      cableProgress: this.cableProgress,
      pullProgress: this.pullProgress,
      cableSweepSamples: this.cableSweepSamples,
      playerSweepSamples: this.playerSweepSamples,
      failureReason: this.failure,
      recoveryTrigger: this.recoveryTrigger,
      safeRecoveryPoint: this.safeGround.point,
      health: this.playerHealth,
      maxHealth: PLAYER_MAX_HEALTH as 3,
      combatPhaseUpdate: lastProcessedUpdate,
      combatIntents: Object.freeze([...combatIntents]),
      primaryBufferUpdates: this.primaryBufferUpdates,
      dodgeBufferUpdates: this.dodgeBufferUpdates,
      attackSequenceId: this.attackSequenceId,
      attackStepIndex: this.attackStepIndex,
      attackLockedFacing: this.attackLockedFacing === null
        ? null
        : Object.freeze({ ...this.attackLockedFacing }),
      attackChainQueued: this.attackChainQueued,
      dodgeDirection: this.dodgeDirection === null
        ? null
        : Object.freeze({ ...this.dodgeDirection }),
      dodgeInvulnerable,
      hitstunSourceId: this.hitstunSourceId,
      hitstunSequenceId: this.hitstunSequenceId,
      combatRecoveryActive: this.combatRecoveryActive,
      healthRestored,
    });
  }

  private enter(state: PlayerActionState): void {
    const previousState = this.stateValue;
    this.stateValue = state;
    this.phaseUpdate = 0;
    // Primary/dodge buffers authorize a Grounded start only when the edge was
    // sampled while already Grounded. An edge from a noncancellable action may
    // remain observable while that action runs, but it cannot cross the state
    // boundary and start a new action on the following fixed update.
    if (state === 'Grounded' && previousState !== 'Grounded') {
      this.primaryBufferUpdates = 0;
      this.dodgeBufferUpdates = 0;
    }
    if (state !== 'Grounded') this.safeGround.resetProgress();
    if (state === 'Seeking') {
      this.failure = 'none';
      this.recoveryTrigger = 'none';
      this.cableProgress = 0;
      this.pullProgress = 0;
      this.cableSweepSamples = 0;
      this.playerSweepSamples = 0;
      this.lastAppliedPullIndex = null;
      this.grappleAttemptCounter += 1;
      this.activeGrappleAttemptId = this.grappleAttemptCounter;
    }
    if (state !== 'Seeking') {
      this.stableTargetKey = null;
      this.stableTargetUpdates = 0;
      this.candidateTarget = null;
    }
    if (['Grounded', 'Landing', 'Falling', 'Recovering', 'AttackWindup', 'AttackActive', 'AttackRecovery', 'Dodging', 'Hitstun'].includes(state)) {
      this.selectionValue = EMPTY_GRAPPLE_SELECTION;
      this.combatSelectionValue = EMPTY_COMBAT_SELECTION;
    }
    if (state === 'Grounded' || state === 'Falling' || isCombatActionState(state)) this.clearGrapple();
    if (state === 'Falling') this.fallingSeconds = 0;
  }

  private enterCombatState(state: PlayerActionState): void {
    this.enter(state);
    this.combatUpdatesProcessed = 0;
  }

  private captureCombatEdges(input: PlayerInputSnapshot): void {
    if (input.primary?.pressed === true) this.primaryBufferUpdates = DIGITAL_BUFFER_UPDATES;
    if (input.dodge?.pressed === true) this.dodgeBufferUpdates = DIGITAL_BUFFER_UPDATES;
  }

  private ageCombatBuffers(): void {
    this.primaryBufferUpdates = Math.max(0, this.primaryBufferUpdates - 1);
    this.dodgeBufferUpdates = Math.max(0, this.dodgeBufferUpdates - 1);
  }

  private beginAttack(step: 1 | 2): void {
    if (step === 1) {
      this.attackSequenceCounter += 1;
      this.attackSequenceId = this.attackSequenceCounter;
      this.attackChainQueued = false;
    } else if (this.attackSequenceId === null) {
      throw new Error('Second attack requires an existing sequence');
    }
    if (step === 2) this.attackChainQueued = false;
    this.attackStepIndex = step;
    this.attackLockedFacing = normalizeDirection({
      x: this.motor.facing.x,
      z: this.motor.facing.y,
    }, { x: 0, z: 1 });
    this.enterCombatState('AttackWindup');
  }

  private requireAttackStep(): 1 | 2 {
    if (this.attackStepIndex === null) throw new Error('Attack state requires a step index');
    return this.attackStepIndex;
  }

  private captureAttackChainPress(input: PlayerInputSnapshot): void {
    if (input.primary?.pressed !== true || this.attackStepIndex !== 1) return;
    const legal = (
      this.stateValue === 'AttackActive'
      && this.combatUpdatesProcessed >= 1
      && this.combatUpdatesProcessed <= 3
    ) || (
      this.stateValue === 'AttackRecovery'
      && this.combatUpdatesProcessed >= 0
      && this.combatUpdatesProcessed <= 6
    );
    if (!legal) return;
    this.attackChainQueued = true;
    this.primaryBufferUpdates = 0;
  }

  private beginDodge(input: PlayerInputSnapshot): void {
    const movementDirection = worldDirectionFromMove(input.move);
    this.dodgeDirection = movementDirection ?? normalizeDirection({
      x: this.motor.facing.x,
      z: this.motor.facing.y,
    }, { x: 0, z: 1 });
    this.clearAttackTruth();
    this.enterCombatState('Dodging');
  }

  private beginHitstun(threat: CombatThreatSnapshot): void {
    const dx = this.motor.position.x - threat.enemy.position.x;
    const dz = this.motor.position.z - threat.enemy.position.z;
    this.hitstunDirection = normalizeDirection(
      { x: dx, z: dz },
      threat.enemy.facing,
    );
    this.hitstunSourceId = threat.enemyContact?.sourceId ?? threat.enemy.id;
    this.hitstunSequenceId = threat.enemyContact?.sequenceId ?? threat.enemy.attackSequenceId;
    this.enterCombatState('Hitstun');
  }

  private beginCombatRecovery(resetPoint: PlainPoint3): void {
    this.failure = 'none';
    this.recoveryTrigger = 'none';
    this.combatRecoveryActive = true;
    this.combatRecoveryPoint = point(resetPoint);
    this.enterCombatState('Recovering');
  }

  private clearAttackTruth(): void {
    this.attackSequenceId = null;
    this.attackStepIndex = null;
    this.attackLockedFacing = null;
    this.attackChainQueued = false;
  }

  private clearCombatActionTruth(): void {
    this.clearAttackTruth();
    this.dodgeDirection = null;
    this.hitstunDirection = null;
    this.hitstunSourceId = null;
    this.hitstunSequenceId = null;
    if (this.combatRecoveryActive) {
      this.combatRecoveryActive = false;
      this.combatRecoveryPoint = null;
    }
  }

  private isDodgeInvulnerableForContact(): boolean {
    return this.stateValue === 'Dodging'
      && this.combatUpdatesProcessed >= 2
      && this.combatUpdatesProcessed <= 9;
  }

  private combatHitstopFreezesCurrentState(): boolean {
    return this.stateValue === 'Grounded'
      || isCombatActionState(this.stateValue)
      || (this.stateValue === 'Recovering' && this.combatRecoveryActive);
  }

  private applyCombatDisplacement(
    direction: PlanarDirection,
    distance: number,
    fixedSeconds: number,
  ): void {
    const from = point(this.motor.position);
    let lastClear = from;
    if (distance > 0) {
      const intervals = Math.max(1, Math.ceil(distance / 0.1));
      for (let index = 1; index <= intervals; index += 1) {
        this.playerSweepSamples += 1;
        const progress = index / intervals;
        const horizontal = {
          x: from.x + direction.x * distance * progress,
          y: lastClear.y,
          z: from.z + direction.z * distance * progress,
        };
        const sampled = this.environment.sampleSupport(horizontal, PLAYER_RADIUS);
        const candidate = point({ ...horizontal, y: sampled.groundY });
        const support = this.environment.sampleSupport(candidate, PLAYER_RADIUS);
        if (
          !support.supported
          || !support.clear
          || support.inRecovery
          || this.environment.findRecoveryVolume(candidate) !== null
          || this.playerVolumeBlocked(candidate)
        ) break;
        lastClear = candidate;
      }
    }
    const velocity = {
      x: (lastClear.x - from.x) / fixedSeconds,
      y: (lastClear.y - from.y) / fixedSeconds,
      z: (lastClear.z - from.z) / fixedSeconds,
    };
    this.motor.writeKinematic(lastClear, velocity);
    const moved = Math.hypot(lastClear.x - from.x, lastClear.z - from.z);
    if (moved > 1e-9) this.motor.facing.set(direction.x, direction.z);
  }

  private trackCandidate(): void {
    const target = this.candidateTarget;
    if (target === null) {
      this.stableTargetKey = null;
      this.stableTargetUpdates = 0;
      return;
    }
    const key = target.kind === 'fixed-anchor'
      ? `fixed-anchor:${target.record.definition.id}`
      : `fixed-combat-socket:${target.definition.id}:${target.definition.digest}`;
    if (key === this.stableTargetKey) this.stableTargetUpdates += 1;
    else {
      this.stableTargetKey = key;
      this.stableTargetUpdates = 1;
    }
  }

  private lockCandidateTarget(): void {
    const target = this.candidateTarget;
    if (target === null) throw new Error('A stable grapple candidate is required to lock');
    this.lockedTarget = target;
    if (target.kind === 'fixed-anchor') {
      this.lockedCombatCable = null;
      this.cable = createLockedCableFlight({
        targetId: target.record.definition.id,
        start: point(this.motor.position),
        socket: target.record.definition.socket,
      });
      return;
    }
    const lock = createLockedCombatCable({
      evaluation: this.combatSelectionValue,
      start: point(this.motor.position),
    });
    this.lockedCombatCable = lock;
    this.cable = lock.flight;
  }

  private resolveCombinedAttemptFailure(): GrappleFailureReason {
    const combat = this.combatSelectionValue;
    if (combat.definition === null || combat.rejectionReasons.includes('no-window')) {
      return resolveGrappleAttemptFailure(this.selectionValue);
    }
    if (combat.rejectionReasons.includes('target-unavailable')) return 'target-unavailable';
    if (combat.rejectionReasons.includes('occluded')) return 'occluded';
    return 'no-candidate';
  }

  private trackSafe(): SupportSample {
    const support = this.environment.sampleSupport(this.motor.position, 0.34);
    this.safeGround.update(point(this.motor.position), support);
    return support;
  }

  private refreshSelection(
    aim: Readonly<{ x: number; z: number }>,
    threat?: CombatThreatSnapshot,
  ): void {
    const anchors = this.environment.getGrappleAnchors();
    const startedAt = highResolutionNow();
    const playerChest = {
      x: this.motor.position.x,
      y: this.motor.position.y + 1.1,
      z: this.motor.position.z,
    };
    const selection = selectGrappleAnchor({
      playerChest,
      aimWorld: aim,
      anchors,
      occupancy: this.environment,
    });
    const combatSelection = threat === undefined
      ? EMPTY_COMBAT_SELECTION
      : evaluateCombatSocketTarget({
        playerChest,
        aimWorld: aim,
        occupancy: this.environment,
        encounter: threat,
      });
    const combined = arbitrateGrappleTarget(selection, combatSelection);
    const milliseconds = Math.max(0, highResolutionNow() - startedAt);
    this.environment.recordTargetQueryMilliseconds?.(milliseconds);
    this.selectionValue = selection;
    this.combatSelectionValue = combatSelection;
    this.candidateTarget = 'kind' in combined && combined.kind === 'fixed-combat-socket'
      ? Object.freeze({
        kind: 'fixed-combat-socket' as const,
        definition: combined.definition,
      })
      : selection.selected === null
        ? null
        : Object.freeze({
          kind: 'fixed-anchor' as const,
          record: selection.selected.anchor,
        });
  }

  private revalidateLockedTarget(
    checkLineOfSight: boolean,
    threat?: CombatThreatSnapshot,
  ): GrappleFailureReason {
    const target = this.lockedTarget;
    if (target === null) return 'target-unavailable';
    if (target.kind === 'fixed-combat-socket') {
      const lock = this.lockedCombatCable;
      if (lock === null || threat === undefined) return 'target-unavailable';
      return revalidateLockedCombatCable({
        lock,
        playerChest: {
          x: this.motor.position.x,
          y: this.motor.position.y + 1.1,
          z: this.motor.position.z,
        },
        occupancy: this.environment,
        encounter: threat,
      }).failureReason;
    }
    const record = target.record;
    const current = this.environment.getGrappleAnchors()
      .find((anchor) => anchor.definition.id === record.definition.id);
    if (
      current === undefined
      || current.expectedDigest !== record.expectedDigest
      || current.socketDigest !== record.socketDigest
      || current.landingDigest !== record.landingDigest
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
    this.lockedCombatCable = null;
    this.cable = null;
    this.pull = null;
    this.candidateTarget = null;
    this.stableTargetKey = null;
    this.stableTargetUpdates = 0;
    this.activeGrappleAttemptId = null;
    this.combatSelectionValue = EMPTY_COMBAT_SELECTION;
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

function isCombatActionState(state: PlayerActionState): state is Extract<
  PlayerActionState,
  'AttackWindup' | 'AttackActive' | 'AttackRecovery' | 'Dodging' | 'Hitstun'
> {
  return state === 'AttackWindup'
    || state === 'AttackActive'
    || state === 'AttackRecovery'
    || state === 'Dodging'
    || state === 'Hitstun';
}

function normalizeDirection(
  value: PlanarDirection,
  fallback: PlanarDirection,
): PlanarDirection {
  const magnitude = Math.hypot(value.x, value.z);
  const source = magnitude > 1e-9 ? value : fallback;
  const sourceMagnitude = Math.hypot(source.x, source.z);
  if (!Number.isFinite(sourceMagnitude) || sourceMagnitude <= 1e-9) {
    throw new RangeError('Combat direction and fallback cannot both be zero');
  }
  return Object.freeze({ x: source.x / sourceMagnitude, z: source.z / sourceMagnitude });
}

function worldDirectionFromMove(
  move: PlayerInputSnapshot['move'],
): PlanarDirection | null {
  if (!move.active) return null;
  const worldX = (move.screenX - move.screenY) * Math.SQRT1_2;
  const worldZ = (-move.screenX - move.screenY) * Math.SQRT1_2;
  if (Math.hypot(worldX, worldZ) <= 1e-9) return null;
  return normalizeDirection({ x: worldX, z: worldZ }, { x: 0, z: 1 });
}
