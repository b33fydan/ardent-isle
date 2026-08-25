import type { DigitalButtonInput, PlayerInputSource } from '../player/Input.ts';
import type { CombatThreatSnapshot, GroundingPulseIntent } from '../combat/types.ts';
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  FIRST_NIGHT_DEFINITION,
  WARD_EMBER_DEFINITION,
  containsPointInFirstNightEntry,
  getGroundingBeaconPositionForCell,
} from '../world/archiveFirstNight.ts';

export type ArchiveResourceState = 'locked' | 'available' | 'carried' | 'spent';
export type ArchiveCyclePhase = 'day' | 'dusk-return' | 'dusk-arming' | 'night' | 'first-dawn';
export type ArchiveNightOutcome = 'pending' | 'defeated';
export type ArchiveFactKind = 'ward-ember' | 'archive-threshold' | 'first-night';
export type InteractionBufferClearReason =
  | 'input-disabled'
  | 'input-disconnected'
  | 'blur'
  | 'page-suspended';
export type HigherPriorityAction = 'primary' | 'dodge' | 'grapple' | 'forced-response';

export interface PlanarPoint {
  readonly x: number;
  readonly z: number;
}

export interface WorldPoint extends PlanarPoint {
  readonly y: number;
}

export interface ArchiveFirstNightState {
  readonly resourceState: ArchiveResourceState;
  readonly beaconPlaced: boolean;
  readonly beaconCellX: number | null;
  readonly beaconCellZ: number | null;
  readonly cyclePhase: ArchiveCyclePhase;
  readonly phaseUpdate: number;
  readonly nightOutcome: ArchiveNightOutcome;
}

export interface ArchiveResidentFactEvidence {
  readonly kind: ArchiveFactKind;
  readonly id: string;
  readonly digest: string;
  readonly ownerChunk: Readonly<{ x: number; z: number }>;
  /** The streaming authority sets this false for stale or quarantined revisions. */
  readonly revisionValid: boolean;
}

/**
 * Read-only world seams. The controller never holds live scene objects and
 * never mutates streaming, terrain, collision, or landmark state.
 */
export interface ArchiveFirstNightWorldQueries {
  readonly residentFacts: (kind: ArchiveFactKind) => readonly ArchiveResidentFactEvidence[];
  readonly supportHeightAt: (cell: PlanarPoint) => number | null;
  readonly isClearAt: (position: WorldPoint, radius: number) => boolean;
  readonly isRoadCell: (cell: PlanarPoint) => boolean;
  readonly hasBlockerAt: (cell: PlanarPoint) => boolean;
  readonly hasLandmarkAt: (cell: PlanarPoint) => boolean;
}

export interface DurableEncounterOutcome {
  readonly id: string;
  readonly digest: string;
  readonly state: 'pending' | 'defeated';
  readonly durable: boolean;
}

/** Outcome truth is injected; this controller does not own either encounter. */
export interface ArchiveEncounterOutcomes {
  readonly cinder: DurableEncounterOutcome;
  readonly firstNight: DurableEncounterOutcome;
}

export interface ArchiveCycleEligibility {
  readonly playableExploration: boolean;
  readonly inputEnabled: boolean;
  readonly visibleTerrainComplete: boolean;
  readonly pageSuspended: boolean;
}

export interface ArchiveInteractionActionResult {
  readonly beforeState: string;
  readonly afterState: string;
  readonly startedAction: HigherPriorityAction | null;
  readonly lockedGrappleTargetId: string | null;
}

export interface WardEmberInteractionTarget {
  readonly kind: 'ward-ember';
  readonly key: string;
  readonly id: string;
  readonly digest: string;
  readonly position: WorldPoint;
  readonly eligible: boolean;
  readonly invalidReason: InteractionRejectionReason | null;
}

export interface BeaconCellInteractionTarget {
  readonly kind: 'beacon-cell';
  readonly key: string;
  readonly id: string;
  readonly digest: string;
  readonly cell: PlanarPoint;
  readonly position: WorldPoint;
  readonly eligible: boolean;
  readonly invalidReason: InteractionRejectionReason | null;
}

export type ArchiveInteractionTarget = WardEmberInteractionTarget | BeaconCellInteractionTarget;

export type InteractionRejectionReason =
  | 'no-target'
  | 'action-priority'
  | 'not-grounded'
  | 'wrong-resource-state'
  | 'already-placed'
  | 'not-resident'
  | 'out-of-range'
  | 'unsupported'
  | 'blocked'
  | 'road-cell'
  | 'landmark-cell'
  | 'player-clearance'
  | 'stale-plan';

export interface ArchiveInteractionPlan {
  readonly fixedUpdate: number;
  readonly inputSource: PlayerInputSource;
  readonly interactionRequested: boolean;
  readonly previewTarget: ArchiveInteractionTarget | null;
  readonly lockedTarget: ArchiveInteractionTarget | null;
  readonly lockExpiresAfterUpdate: number | null;
  readonly lockUpdatesRemaining: number;
  readonly bufferClearReason: InteractionBufferClearReason | null;
}

interface ArchiveEventBase {
  readonly fixedUpdate: number;
}

export interface InteractionRejectedEvent extends ArchiveEventBase {
  readonly type: 'interaction-rejected';
  readonly source: PlayerInputSource;
  readonly targetKey: string | null;
  readonly reason: InteractionRejectionReason;
}

export interface InteractionBufferClearedEvent extends ArchiveEventBase {
  readonly type: 'interaction-buffer-cleared';
  readonly reason: InteractionBufferClearReason | 'action-priority';
  readonly targetKey: string | null;
}

export interface ResourceChangedEvent extends ArchiveEventBase {
  readonly type: 'resource-changed';
  readonly from: ArchiveResourceState;
  readonly to: ArchiveResourceState;
  readonly cause: 'watcher-defeated' | 'ember-collected' | 'beacon-placed';
}

export interface WardEmberCollectedEvent extends ArchiveEventBase {
  readonly type: 'ward-ember-collected';
  readonly source: PlayerInputSource;
  readonly targetId: string;
}

export interface BeaconPlacedEvent extends ArchiveEventBase {
  readonly type: 'beacon-placed';
  readonly source: PlayerInputSource;
  readonly beaconId: string;
  readonly cell: PlanarPoint;
  readonly position: WorldPoint;
}

export interface CyclePhaseChangedEvent extends ArchiveEventBase {
  readonly type: 'cycle-phase-changed';
  readonly from: ArchiveCyclePhase;
  readonly to: ArchiveCyclePhase;
  readonly cause: 'ember-collected' | 'beacon-placed' | 'arming-complete' | 'night-defeated';
}

export interface NightActivationReadyEvent extends ArchiveEventBase {
  readonly type: 'night-activation-ready';
  readonly encounterId: string;
  readonly encounterDigest: string;
}

export type ArchiveFirstNightEvent =
  | InteractionRejectedEvent
  | InteractionBufferClearedEvent
  | ResourceChangedEvent
  | WardEmberCollectedEvent
  | BeaconPlacedEvent
  | CyclePhaseChangedEvent
  | NightActivationReadyEvent;

export interface ArchiveFirstNightSnapshot extends ArchiveFirstNightState {
  readonly beaconCell: PlanarPoint | null;
  readonly previewTarget: ArchiveInteractionTarget | null;
  readonly lockedTarget: ArchiveInteractionTarget | null;
  readonly lockUpdatesRemaining: number;
  readonly carriedCount: 0 | 1;
  readonly availablePickupCount: 0 | 1;
  readonly placedBeaconCount: 0 | 1;
  readonly conservedResourceCount: 0 | 1;
  readonly nightActivationReady: boolean;
}

export interface PlanArchiveFirstNightInput {
  readonly fixedUpdate: number;
  readonly interact: DigitalButtonInput;
  readonly inputSource: PlayerInputSource;
  readonly playerPosition: WorldPoint;
  readonly world: ArchiveFirstNightWorldQueries;
  readonly clearBuffer?: InteractionBufferClearReason | null;
}

export interface CommitArchiveFirstNightInput {
  readonly plan: ArchiveInteractionPlan;
  readonly postPlayerPosition: WorldPoint;
  readonly action: ArchiveInteractionActionResult;
  readonly cycle: ArchiveCycleEligibility;
  readonly outcomes: ArchiveEncounterOutcomes;
  readonly world: ArchiveFirstNightWorldQueries;
}

export interface ArchiveFirstNightStep {
  readonly snapshot: ArchiveFirstNightSnapshot;
  readonly events: readonly ArchiveFirstNightEvent[];
}

export interface PlanArchiveGroundingPulseInput {
  readonly fixedUpdate: number;
  readonly threat: CombatThreatSnapshot | null;
}

interface LockedInteraction {
  readonly target: ArchiveInteractionTarget;
  readonly pressedAtUpdate: number;
  readonly expiresAfterUpdate: number;
}

const INTERACTION_LOCK_UPDATES = 3;
const DUSK_BLEND_UPDATES = 240;
const DUSK_ARMING_UPDATES = 480;
const DAWN_BLEND_UPDATES = 240;
const PLAYER_CLEAR_RADIUS = 0.34;

export const CLEAN_ARCHIVE_FIRST_NIGHT_STATE: ArchiveFirstNightState = Object.freeze({
  resourceState: 'locked',
  beaconPlaced: false,
  beaconCellX: null,
  beaconCellZ: null,
  cyclePhase: 'day',
  phaseUpdate: 0,
  nightOutcome: 'pending',
});

/**
 * Bounded Slice 3A plan/commit authority. It owns only scalar archive-loop
 * truth and returns immutable snapshots/events for external writers and views.
 */
export class ArchiveFirstNightController {
  private state: ArchiveFirstNightState;
  private lockedInteraction: LockedInteraction | null = null;
  private lastPlanUpdate = -1;
  private pendingPlan: ArchiveInteractionPlan | null = null;
  private previewTarget: ArchiveInteractionTarget | null = null;
  private nightActivationReady = false;
  private nightActivationEventEmitted = false;

  constructor(initialState: ArchiveFirstNightState = CLEAN_ARCHIVE_FIRST_NIGHT_STATE) {
    assertArchiveState(initialState);
    this.state = freezeState(initialState);
  }

  plan(input: PlanArchiveFirstNightInput): ArchiveInteractionPlan {
    assertFixedUpdate(input.fixedUpdate);
    assertPoint(input.playerPosition);
    if (input.fixedUpdate <= this.lastPlanUpdate) {
      throw new RangeError('Archive interaction plans require strictly increasing fixed updates');
    }
    this.lastPlanUpdate = input.fixedUpdate;

    const clearReason = input.clearBuffer ?? null;
    if (clearReason !== null) this.lockedInteraction = null;
    this.expireLock(input.fixedUpdate);
    this.previewTarget = this.selectPreviewTarget(input.playerPosition, input.world);

    if (input.interact.pressed && clearReason === null && this.lockedInteraction === null && this.previewTarget !== null) {
      this.lockedInteraction = Object.freeze({
        target: this.previewTarget,
        pressedAtUpdate: input.fixedUpdate,
        expiresAfterUpdate: input.fixedUpdate + INTERACTION_LOCK_UPDATES - 1,
      });
    }

    const plan = Object.freeze({
      fixedUpdate: input.fixedUpdate,
      inputSource: input.inputSource,
      interactionRequested: input.interact.pressed && clearReason === null,
      previewTarget: this.previewTarget,
      lockedTarget: this.lockedInteraction?.target ?? null,
      lockExpiresAfterUpdate: this.lockedInteraction?.expiresAfterUpdate ?? null,
      lockUpdatesRemaining: this.lockUpdatesRemaining(input.fixedUpdate),
      bufferClearReason: clearReason,
    });
    this.pendingPlan = plan;
    return plan;
  }

  commit(input: CommitArchiveFirstNightInput): ArchiveFirstNightStep {
    if (input.plan !== this.pendingPlan || input.plan.fixedUpdate !== this.lastPlanUpdate) {
      return this.stalePlanStep(input.plan.fixedUpdate);
    }
    assertPoint(input.postPlayerPosition);
    const update = input.plan.fixedUpdate;
    const events: ArchiveFirstNightEvent[] = [];
    let phaseChanged = false;
    let enteredNight = false;

    if (input.plan.bufferClearReason !== null) {
      events.push(Object.freeze({
        type: 'interaction-buffer-cleared',
        fixedUpdate: update,
        reason: input.plan.bufferClearReason,
        targetKey: null,
      }));
    }

    phaseChanged = this.applyEncounterOutcomes(update, input.outcomes, events) || phaseChanged;

    if (input.plan.interactionRequested) {
      const target = input.plan.lockedTarget;
      if (target === null) {
        events.push(rejected(update, input.plan.inputSource, null, 'no-target'));
      } else if (input.action.startedAction !== null) {
        events.push(rejected(update, input.plan.inputSource, target.key, 'action-priority'));
        events.push(Object.freeze({
          type: 'interaction-buffer-cleared',
          fixedUpdate: update,
          reason: 'action-priority',
          targetKey: target.key,
        }));
        this.lockedInteraction = null;
      } else if (input.action.beforeState !== 'Grounded' || input.action.afterState !== 'Grounded') {
        events.push(rejected(update, input.plan.inputSource, target.key, 'not-grounded'));
        this.lockedInteraction = null;
      } else {
        const invalidReason = this.revalidateLockedTarget(target, input.postPlayerPosition, input.world);
        if (invalidReason !== null) {
          events.push(rejected(update, input.plan.inputSource, target.key, invalidReason));
        } else if (target.kind === 'ward-ember') {
          phaseChanged = this.collectWardEmber(update, input.plan.inputSource, events) || phaseChanged;
        } else {
          phaseChanged = this.placeBeacon(update, input.plan.inputSource, target, events) || phaseChanged;
        }
      }
    }

    if (!phaseChanged && isEligibleCycleUpdate(input.cycle)) {
      enteredNight = this.advanceCycle(update, events);
    }

    this.nightActivationReady = !enteredNight
      && this.state.cyclePhase === 'night'
      && this.state.nightOutcome === 'pending'
      && isEligibleCycleUpdate(input.cycle)
      && input.action.afterState === 'Grounded'
      && input.action.lockedGrappleTargetId === null
      && containsPointInFirstNightEntry(input.postPlayerPosition)
      && residentFactIsValid('first-night', input.world);
    if (this.nightActivationReady && !this.nightActivationEventEmitted) {
      events.push(Object.freeze({
        type: 'night-activation-ready',
        fixedUpdate: update,
        encounterId: FIRST_NIGHT_DEFINITION.id,
        encounterDigest: FIRST_NIGHT_DEFINITION.digest,
      }));
      this.nightActivationEventEmitted = true;
    }
    if (this.state.cyclePhase !== 'night') {
      this.nightActivationReady = false;
      this.nightActivationEventEmitted = false;
    }

    this.pendingPlan = null;
    assertArchiveState(this.state);
    return Object.freeze({
      snapshot: this.snapshot(update),
      events: Object.freeze(events),
    });
  }

  snapshot(fixedUpdate = this.lastPlanUpdate): ArchiveFirstNightSnapshot {
    const resource = resourceCounts(this.state.resourceState);
    const beaconCell = this.state.beaconPlaced
      ? Object.freeze({ x: this.state.beaconCellX!, z: this.state.beaconCellZ! })
      : null;
    return Object.freeze({
      ...this.state,
      beaconCell,
      previewTarget: this.previewTarget,
      lockedTarget: this.lockedInteraction?.target ?? null,
      lockUpdatesRemaining: this.lockUpdatesRemaining(fixedUpdate),
      ...resource,
      nightActivationReady: this.nightActivationReady,
    });
  }

  /**
   * Plans the one immutable Beacon pulse before the player update. The selected
   * encounter remains the validating commit authority.
   */
  planGroundingPulse(input: PlanArchiveGroundingPulseInput): GroundingPulseIntent | null {
    assertFixedUpdate(input.fixedUpdate);
    const threat = input.threat;
    if (
      threat === null
      || threat.fixedUpdate !== input.fixedUpdate
      || this.state.cyclePhase !== 'night'
      || this.state.resourceState !== 'spent'
      || !this.state.beaconPlaced
      || this.state.beaconCellX === null
      || this.state.beaconCellZ === null
      || threat.encounterId !== FIRST_NIGHT_DEFINITION.id
      || threat.definitionDigest !== FIRST_NIGHT_DEFINITION.digest
      || (threat.enemy.phase !== 'Approach' && threat.enemy.phase !== 'Telegraph')
    ) {
      return null;
    }
    const attempt = threat.groundingPulseAttempt;
    if (attempt === undefined || attempt.spent) return null;
    const sourcePosition = getGroundingBeaconPositionForCell({
      x: this.state.beaconCellX,
      z: this.state.beaconCellZ,
    });
    if (
      attempt.sourceId !== ARCHIVE_THRESHOLD_DEFINITION.beacon.id
      || attempt.sourceDigest !== ARCHIVE_THRESHOLD_DEFINITION.digest
      || attempt.radius !== ARCHIVE_THRESHOLD_DEFINITION.beacon.pulseRadius
      || attempt.sourcePosition.x !== sourcePosition.x
      || attempt.sourcePosition.y !== sourcePosition.y
      || attempt.sourcePosition.z !== sourcePosition.z
      || planarDistance(attempt.sourcePosition, threat.enemy.position) > attempt.radius
    ) {
      return null;
    }
    return Object.freeze({
      kind: 'grounding-pulse' as const,
      fixedUpdate: input.fixedUpdate,
      attemptId: attempt.attemptId,
      sourceId: attempt.sourceId,
      sourceDigest: attempt.sourceDigest,
      sourcePosition: attempt.sourcePosition,
      radius: attempt.radius,
      targetId: threat.enemy.id,
      targetDigest: threat.definitionDigest,
    });
  }

  private selectPreviewTarget(
    playerPosition: WorldPoint,
    world: ArchiveFirstNightWorldQueries,
  ): ArchiveInteractionTarget | null {
    if (this.state.resourceState === 'available') {
      const distance = planarDistance(playerPosition, WARD_EMBER_DEFINITION.position);
      if (distance > WARD_EMBER_DEFINITION.interactRadius) return null;
      return makeWardTarget(this.validateWard(playerPosition, world));
    }
    if (this.state.resourceState !== 'carried' || this.state.beaconPlaced) return null;

    const candidates: Array<{ cell: PlanarPoint; distanceSquared: number }> = [];
    const { minCell, maxCell } = ARCHIVE_THRESHOLD_DEFINITION.buildZone;
    for (let z = minCell.z; z <= maxCell.z; z += 1) {
      for (let x = minCell.x; x <= maxCell.x; x += 1) {
        const position = getGroundingBeaconPositionForCell({ x, z });
        const dx = playerPosition.x - position.x;
        const dz = playerPosition.z - position.z;
        candidates.push({ cell: Object.freeze({ x, z }), distanceSquared: dx * dx + dz * dz });
      }
    }
    candidates.sort((left, right) => (
      left.distanceSquared - right.distanceSquared
      || left.cell.z - right.cell.z
      || left.cell.x - right.cell.x
    ));
    const selected = candidates[0]!;
    if (Math.sqrt(selected.distanceSquared) > ARCHIVE_THRESHOLD_DEFINITION.beacon.interactRadius) return null;
    return makeBeaconTarget(selected.cell, this.validateBeaconCell(selected.cell, playerPosition, world));
  }

  private revalidateLockedTarget(
    target: ArchiveInteractionTarget,
    playerPosition: WorldPoint,
    world: ArchiveFirstNightWorldQueries,
  ): InteractionRejectionReason | null {
    if (target.kind === 'ward-ember') {
      if (target.id !== WARD_EMBER_DEFINITION.id || target.digest !== WARD_EMBER_DEFINITION.digest) return 'not-resident';
      return this.validateWard(playerPosition, world);
    }
    if (
      target.id !== ARCHIVE_THRESHOLD_DEFINITION.beacon.id
      || target.digest !== ARCHIVE_THRESHOLD_DEFINITION.digest
    ) return 'not-resident';
    return this.validateBeaconCell(target.cell, playerPosition, world);
  }

  private validateWard(
    playerPosition: WorldPoint,
    world: ArchiveFirstNightWorldQueries,
  ): InteractionRejectionReason | null {
    if (this.state.resourceState !== 'available') return 'wrong-resource-state';
    if (!residentFactIsValid('ward-ember', world)) return 'not-resident';
    if (world.supportHeightAt(WARD_EMBER_DEFINITION.supportCell) !== 8) return 'unsupported';
    if (!world.isClearAt(WARD_EMBER_DEFINITION.position, PLAYER_CLEAR_RADIUS)) return 'blocked';
    if (planarDistance(playerPosition, WARD_EMBER_DEFINITION.position) > WARD_EMBER_DEFINITION.interactRadius) {
      return 'out-of-range';
    }
    return null;
  }

  private validateBeaconCell(
    cell: PlanarPoint,
    playerPosition: WorldPoint,
    world: ArchiveFirstNightWorldQueries,
  ): InteractionRejectionReason | null {
    if (this.state.resourceState !== 'carried') return 'wrong-resource-state';
    if (this.state.beaconPlaced) return 'already-placed';
    if (!isBuildCell(cell)) return 'not-resident';
    if (!residentFactIsValid('archive-threshold', world)) return 'not-resident';
    const position = getGroundingBeaconPositionForCell(cell);
    if (planarDistance(playerPosition, position) > ARCHIVE_THRESHOLD_DEFINITION.beacon.interactRadius) return 'out-of-range';
    if (world.supportHeightAt(cell) !== ARCHIVE_THRESHOLD_DEFINITION.buildZone.groundY) return 'unsupported';
    if (!world.isClearAt(position, PLAYER_CLEAR_RADIUS)) return 'blocked';
    if (world.isRoadCell(cell)) return 'road-cell';
    if (world.hasBlockerAt(cell)) return 'blocked';
    if (world.hasLandmarkAt(cell)) return 'landmark-cell';
    if (planarDistance(playerPosition, position) < ARCHIVE_THRESHOLD_DEFINITION.beacon.minimumPlayerClearance) {
      return 'player-clearance';
    }
    return null;
  }

  private collectWardEmber(
    fixedUpdate: number,
    source: PlayerInputSource,
    events: ArchiveFirstNightEvent[],
  ): boolean {
    if (this.state.resourceState !== 'available') {
      events.push(rejected(fixedUpdate, source, WARD_EMBER_DEFINITION.id, 'wrong-resource-state'));
      return false;
    }
    const fromPhase = this.state.cyclePhase;
    this.changeResource('carried', fixedUpdate, 'ember-collected', events);
    this.state = freezeState({ ...this.state, cyclePhase: 'dusk-return', phaseUpdate: 0 });
    events.push(Object.freeze({
      type: 'ward-ember-collected',
      fixedUpdate,
      source,
      targetId: WARD_EMBER_DEFINITION.id,
    }));
    events.push(phaseEvent(fixedUpdate, fromPhase, 'dusk-return', 'ember-collected'));
    return true;
  }

  private placeBeacon(
    fixedUpdate: number,
    source: PlayerInputSource,
    target: BeaconCellInteractionTarget,
    events: ArchiveFirstNightEvent[],
  ): boolean {
    if (this.state.resourceState !== 'carried' || this.state.beaconPlaced) {
      events.push(rejected(
        fixedUpdate,
        source,
        target.key,
        this.state.beaconPlaced ? 'already-placed' : 'wrong-resource-state',
      ));
      return false;
    }
    const fromPhase = this.state.cyclePhase;
    this.state = freezeState({
      ...this.state,
      resourceState: 'spent',
      beaconPlaced: true,
      beaconCellX: target.cell.x,
      beaconCellZ: target.cell.z,
      cyclePhase: 'dusk-arming',
      phaseUpdate: 0,
    });
    events.push(Object.freeze({
      type: 'resource-changed',
      fixedUpdate,
      from: 'carried',
      to: 'spent',
      cause: 'beacon-placed',
    }));
    events.push(Object.freeze({
      type: 'beacon-placed',
      fixedUpdate,
      source,
      beaconId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
      cell: target.cell,
      position: target.position,
    }));
    events.push(phaseEvent(fixedUpdate, fromPhase, 'dusk-arming', 'beacon-placed'));
    return true;
  }

  private applyEncounterOutcomes(
    fixedUpdate: number,
    outcomes: ArchiveEncounterOutcomes,
    events: ArchiveFirstNightEvent[],
  ): boolean {
    const cinderDefeated = outcomes.cinder.durable
      && outcomes.cinder.state === 'defeated'
      && outcomes.cinder.id === WARD_EMBER_DEFINITION.unlockEncounter.id
      && outcomes.cinder.digest === WARD_EMBER_DEFINITION.unlockEncounter.digest;
    if (cinderDefeated && this.state.resourceState === 'locked') {
      this.changeResource('available', fixedUpdate, 'watcher-defeated', events);
    }

    const nightDefeated = outcomes.firstNight.durable
      && outcomes.firstNight.state === 'defeated'
      && outcomes.firstNight.id === FIRST_NIGHT_DEFINITION.id
      && outcomes.firstNight.digest === FIRST_NIGHT_DEFINITION.digest;
    if (nightDefeated && this.state.cyclePhase === 'night' && this.state.nightOutcome === 'pending') {
      const from = this.state.cyclePhase;
      this.state = freezeState({
        ...this.state,
        cyclePhase: 'first-dawn',
        phaseUpdate: 0,
        nightOutcome: 'defeated',
      });
      events.push(phaseEvent(fixedUpdate, from, 'first-dawn', 'night-defeated'));
      return true;
    }
    return false;
  }

  private advanceCycle(fixedUpdate: number, events: ArchiveFirstNightEvent[]): boolean {
    switch (this.state.cyclePhase) {
      case 'dusk-return':
        this.state = freezeState({
          ...this.state,
          phaseUpdate: Math.min(DUSK_BLEND_UPDATES, this.state.phaseUpdate + 1),
        });
        return false;
      case 'dusk-arming':
        if (this.state.phaseUpdate + 1 >= DUSK_ARMING_UPDATES) {
          this.state = freezeState({ ...this.state, cyclePhase: 'night', phaseUpdate: 0 });
          events.push(phaseEvent(fixedUpdate, 'dusk-arming', 'night', 'arming-complete'));
          this.nightActivationEventEmitted = false;
          return true;
        }
        this.state = freezeState({ ...this.state, phaseUpdate: this.state.phaseUpdate + 1 });
        return false;
      case 'first-dawn':
        this.state = freezeState({
          ...this.state,
          phaseUpdate: Math.min(DAWN_BLEND_UPDATES, this.state.phaseUpdate + 1),
        });
        return false;
      case 'day':
      case 'night':
        return false;
    }
  }

  private changeResource(
    to: ArchiveResourceState,
    fixedUpdate: number,
    cause: ResourceChangedEvent['cause'],
    events: ArchiveFirstNightEvent[],
  ): void {
    const from = this.state.resourceState;
    this.state = freezeState({ ...this.state, resourceState: to });
    events.push(Object.freeze({ type: 'resource-changed', fixedUpdate, from, to, cause }));
  }

  private expireLock(fixedUpdate: number): void {
    if (this.lockedInteraction !== null && fixedUpdate > this.lockedInteraction.expiresAfterUpdate) {
      this.lockedInteraction = null;
    }
  }

  private lockUpdatesRemaining(fixedUpdate: number): number {
    if (this.lockedInteraction === null) return 0;
    return Math.max(0, this.lockedInteraction.expiresAfterUpdate - fixedUpdate + 1);
  }

  private stalePlanStep(fixedUpdate: number): ArchiveFirstNightStep {
    const events: readonly ArchiveFirstNightEvent[] = Object.freeze([
      rejected(fixedUpdate, 'none', null, 'stale-plan'),
    ]);
    return Object.freeze({ snapshot: this.snapshot(), events });
  }
}

function residentFactIsValid(kind: ArchiveFactKind, world: ArchiveFirstNightWorldQueries): boolean {
  const facts = world.residentFacts(kind);
  if (facts.length !== 1) return false;
  const fact = facts[0]!;
  const expected = expectedFact(kind);
  return fact.kind === kind
    && fact.id === expected.id
    && fact.digest === expected.digest
    && fact.ownerChunk.x === expected.ownerChunk.x
    && fact.ownerChunk.z === expected.ownerChunk.z
    && fact.revisionValid;
}

function expectedFact(kind: ArchiveFactKind): Readonly<{
  id: string;
  digest: string;
  ownerChunk: Readonly<{ x: number; z: number }>;
}> {
  switch (kind) {
    case 'ward-ember': return WARD_EMBER_DEFINITION;
    case 'archive-threshold': return ARCHIVE_THRESHOLD_DEFINITION;
    case 'first-night': return FIRST_NIGHT_DEFINITION;
  }
}

function makeWardTarget(invalidReason: InteractionRejectionReason | null): WardEmberInteractionTarget {
  return Object.freeze({
    kind: 'ward-ember',
    key: WARD_EMBER_DEFINITION.id,
    id: WARD_EMBER_DEFINITION.id,
    digest: WARD_EMBER_DEFINITION.digest,
    position: Object.freeze({ ...WARD_EMBER_DEFINITION.position }),
    eligible: invalidReason === null,
    invalidReason,
  });
}

function makeBeaconTarget(
  cell: PlanarPoint,
  invalidReason: InteractionRejectionReason | null,
): BeaconCellInteractionTarget {
  const position = getGroundingBeaconPositionForCell(cell);
  return Object.freeze({
    kind: 'beacon-cell',
    key: `${ARCHIVE_THRESHOLD_DEFINITION.beacon.id}:${cell.x}:${cell.z}`,
    id: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
    digest: ARCHIVE_THRESHOLD_DEFINITION.digest,
    cell: Object.freeze({ ...cell }),
    position: Object.freeze({ ...position }),
    eligible: invalidReason === null,
    invalidReason,
  });
}

function rejected(
  fixedUpdate: number,
  source: PlayerInputSource,
  targetKey: string | null,
  reason: InteractionRejectionReason,
): InteractionRejectedEvent {
  return Object.freeze({ type: 'interaction-rejected', fixedUpdate, source, targetKey, reason });
}

function phaseEvent(
  fixedUpdate: number,
  from: ArchiveCyclePhase,
  to: ArchiveCyclePhase,
  cause: CyclePhaseChangedEvent['cause'],
): CyclePhaseChangedEvent {
  return Object.freeze({ type: 'cycle-phase-changed', fixedUpdate, from, to, cause });
}

function freezeState(value: ArchiveFirstNightState): ArchiveFirstNightState {
  return Object.freeze({ ...value });
}

function resourceCounts(state: ArchiveResourceState): Readonly<{
  carriedCount: 0 | 1;
  availablePickupCount: 0 | 1;
  placedBeaconCount: 0 | 1;
  conservedResourceCount: 0 | 1;
}> {
  return Object.freeze({
    carriedCount: state === 'carried' ? 1 : 0,
    availablePickupCount: state === 'available' ? 1 : 0,
    placedBeaconCount: state === 'spent' ? 1 : 0,
    conservedResourceCount: state === 'locked' ? 0 : 1,
  });
}

function isEligibleCycleUpdate(value: ArchiveCycleEligibility): boolean {
  return value.playableExploration
    && value.inputEnabled
    && value.visibleTerrainComplete
    && !value.pageSuspended;
}

function isBuildCell(cell: PlanarPoint): boolean {
  const { minCell, maxCell } = ARCHIVE_THRESHOLD_DEFINITION.buildZone;
  return Number.isInteger(cell.x)
    && Number.isInteger(cell.z)
    && cell.x >= minCell.x
    && cell.x <= maxCell.x
    && cell.z >= minCell.z
    && cell.z <= maxCell.z;
}

function planarDistance(left: PlanarPoint, right: PlanarPoint): number {
  return Math.hypot(left.x - right.x, left.z - right.z);
}

function assertPoint(value: WorldPoint): void {
  if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.z)) {
    throw new TypeError('Archive controller positions must be finite');
  }
}

function assertFixedUpdate(value: number): void {
  if (!Number.isInteger(value) || value < 0) throw new RangeError('fixedUpdate must be a non-negative integer');
}

function assertArchiveState(value: ArchiveFirstNightState): void {
  if (!Number.isInteger(value.phaseUpdate) || value.phaseUpdate < 0) {
    throw new RangeError('Archive phaseUpdate must be a non-negative integer');
  }
  const hasCell = value.beaconCellX !== null && value.beaconCellZ !== null;
  if (value.beaconPlaced !== hasCell) throw new Error('Beacon placement and cell coordinates must agree');
  if (value.beaconPlaced && !isBuildCell({ x: value.beaconCellX!, z: value.beaconCellZ! })) {
    throw new Error('Placed Beacon cell must belong to the frozen 3 by 3 zone');
  }
  if ((value.resourceState === 'spent') !== value.beaconPlaced) {
    throw new Error('Spent resource and Beacon placement must be atomic');
  }
  if (value.resourceState !== 'spent' && hasCell) throw new Error('Unspent Ember cannot own a Beacon cell');

  switch (value.cyclePhase) {
    case 'day':
      if (!['locked', 'available'].includes(value.resourceState) || value.phaseUpdate !== 0 || value.nightOutcome !== 'pending') {
        throw new Error('Day requires locked/available Ember, update zero, and pending Night');
      }
      break;
    case 'dusk-return':
      if (value.resourceState !== 'carried' || value.phaseUpdate > DUSK_BLEND_UPDATES || value.nightOutcome !== 'pending') {
        throw new Error('Dusk Return requires one carried Ember and update 0..240');
      }
      break;
    case 'dusk-arming':
      if (value.resourceState !== 'spent' || value.phaseUpdate >= DUSK_ARMING_UPDATES || value.nightOutcome !== 'pending') {
        throw new Error('Dusk Arming requires a spent Ember and update 0..479');
      }
      break;
    case 'night':
      if (value.resourceState !== 'spent' || value.phaseUpdate !== 0 || value.nightOutcome !== 'pending') {
        throw new Error('Night requires a placed Beacon, update zero, and pending outcome');
      }
      break;
    case 'first-dawn':
      if (
        value.resourceState !== 'spent'
        || value.phaseUpdate > DAWN_BLEND_UPDATES
        || value.nightOutcome !== 'defeated'
      ) throw new Error('First Dawn requires terminal Night truth and update 0..240');
      break;
  }
}
