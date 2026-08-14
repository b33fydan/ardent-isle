import type { PlayerActionSnapshot, PlayerActionState } from '../player/action/index.ts';

export type GrapplePresentationTruth = 'dynamic' | 'locked' | 'hidden';
export type GrapplePromptPresentationState = 'hidden' | 'visible' | 'valid' | 'invalid';
export type PresentedGrappleTarget = Readonly<{
  kind: 'fixed-anchor' | 'fixed-combat-socket';
  id: string;
  digest: string | null;
  socket: Readonly<{ x: number; y: number; z: number }>;
  landing: Readonly<{ x: number; y: number; z: number }> | null;
}>;
export type PresentedTetherPhase = 'hidden' | 'preview' | 'flight' | 'taut';
export type GrapplePresentationFrame = Readonly<{
  /** The cue actually shown, including a terminal interrupt latch. */
  target: PresentedGrappleTarget | null;
  /** The target that can still accept input on this update. */
  actionableTarget: PresentedGrappleTarget | null;
  tetherPhase: PresentedTetherPhase;
}>;

type MutablePresentedGrappleTarget = {
  kind: PresentedGrappleTarget['kind'];
  id: string;
  digest: string | null;
  socket: PresentedGrappleTarget['socket'];
  landing: PresentedGrappleTarget['landing'];
};

type MutableGrapplePresentationFrame = {
  target: PresentedGrappleTarget | null;
  actionableTarget: PresentedGrappleTarget | null;
  tetherPhase: PresentedTetherPhase;
};

const EMPTY_PRESENTED_SOCKET = Object.freeze({ x: 0, y: 0, z: 0 });

export const GRAPPLE_FIRST_CONTACT_RADIUS = 9;
export const COMBAT_INTERRUPT_LATCH_UPDATES = 18;

export interface GrappleFirstUsePromptInput {
  readonly promptSeen: boolean;
  readonly state: PlayerActionState;
  readonly player: Readonly<{ x: number; z: number }>;
  readonly contactPoint: Readonly<{ x: number; z: number }>;
  readonly outboundResident: boolean;
  readonly outboundVisible: boolean;
  readonly outboundAnchorId: string;
  readonly selectedAnchorId: string | null;
  readonly invalidHoldSeconds: number;
}

/**
 * Presentation may show live eligibility only before lock, and immutable
 * target truth only while the cable owns the action. Terminal/failure poses
 * never inherit an actionable socket cue.
 */
export function resolveGrapplePresentationTruth(
  state: PlayerActionState,
): GrapplePresentationTruth {
  if (state === 'Grounded' || state === 'Seeking') return 'dynamic';
  if (state === 'Firing' || state === 'Pulling') return 'locked';
  return 'hidden';
}

export function resolvePresentedGrappleAnchorId(
  snapshot: PlayerActionSnapshot,
): string | null {
  const target = resolvePresentedGrappleTarget(snapshot);
  return target?.kind === 'fixed-anchor' ? target.id : null;
}

/**
 * Resolves the one world cue that owns preview, tether, audio, and camera.
 * A legal combat ward is categorical over traversal anchors, matching the
 * action controller's targeting arbitration. Locked truth always wins once
 * cable flight begins and terminal states expose no actionable cue.
 */
export function resolvePresentedGrappleTarget(
  snapshot: PlayerActionSnapshot,
): PresentedGrappleTarget | null {
  const truth = resolveGrapplePresentationTruth(snapshot.state);
  if (truth === 'hidden') return null;
  if (truth === 'locked') {
    if (
      snapshot.lockedTargetId === null
      || snapshot.lockedTargetKind === null
      || snapshot.lockedSocket === null
    ) return null;
    return Object.freeze({
      kind: snapshot.lockedTargetKind,
      id: snapshot.lockedTargetId,
      digest: snapshot.lockedTargetDigest,
      socket: snapshot.lockedSocket,
      landing: snapshot.lockedTargetKind === 'fixed-anchor'
        ? snapshot.lockedLanding
        : null,
    });
  }
  if (
    snapshot.combatSelection.eligible
    && snapshot.combatSelection.targetId !== null
    && snapshot.combatSelection.definition !== null
  ) {
    return Object.freeze({
      kind: 'fixed-combat-socket',
      id: snapshot.combatSelection.targetId,
      digest: snapshot.combatSelection.targetDigest,
      socket: snapshot.combatSelection.definition.socket,
      landing: null,
    });
  }
  const anchor = snapshot.selection.selected;
  if (anchor !== null) {
    return Object.freeze({
      kind: 'fixed-anchor',
      id: anchor.anchorId,
      digest: anchor.anchor.expectedDigest,
      socket: anchor.anchor.definition.socket,
      landing: anchor.anchor.definition.landing,
    });
  }
  return null;
}

/**
 * Keeps the 18-update combat latch categorical over newly available route
 * anchors without pretending the already-committed socket is still eligible.
 */
export function resolveGrapplePresentationFrame(
  snapshot: PlayerActionSnapshot,
  interruptLatchTarget: PresentedGrappleTarget | null,
  interruptLatchUpdates: number,
): GrapplePresentationFrame {
  const currentActionTarget = resolvePresentedGrappleTarget(snapshot);
  const latchedTarget = interruptLatchUpdates > 0
    && interruptLatchTarget?.kind === 'fixed-combat-socket'
      ? interruptLatchTarget
      : null;
  const target = latchedTarget ?? currentActionTarget;
  const actionableTarget = latchedTarget === null ? currentActionTarget : null;
  const tetherPhase: PresentedTetherPhase = latchedTarget !== null
    ? 'taut'
    : snapshot.state === 'Seeking'
      ? 'preview'
      : snapshot.state === 'Firing'
        ? 'flight'
        : snapshot.state === 'Pulling'
          ? 'taut'
          : 'hidden';
  return Object.freeze({ target, actionableTarget, tetherPhase });
}

/**
 * Runtime-owned presentation scratch. The App resolves this repeatedly during
 * one fixed update, so the target and frame identities remain stable while
 * their plain fields are overwritten from the current immutable action truth.
 */
export class GrapplePresentationFrameCache {
  readonly #currentTarget: MutablePresentedGrappleTarget = {
    kind: 'fixed-anchor',
    id: '',
    digest: null,
    socket: EMPTY_PRESENTED_SOCKET,
    landing: null,
  };

  readonly #frame: MutableGrapplePresentationFrame = {
    target: null,
    actionableTarget: null,
    tetherPhase: 'hidden',
  };

  resolve(
    snapshot: PlayerActionSnapshot,
    interruptLatchTarget: PresentedGrappleTarget | null,
    interruptLatchUpdates: number,
  ): GrapplePresentationFrame {
    const currentActionTarget = this.#writeCurrentTarget(snapshot);
    const latchedTarget = interruptLatchUpdates > 0
      && interruptLatchTarget?.kind === 'fixed-combat-socket'
        ? interruptLatchTarget
        : null;
    this.#frame.target = latchedTarget ?? currentActionTarget;
    this.#frame.actionableTarget = latchedTarget === null ? currentActionTarget : null;
    this.#frame.tetherPhase = latchedTarget !== null
      ? 'taut'
      : snapshot.state === 'Seeking'
        ? 'preview'
        : snapshot.state === 'Firing'
          ? 'flight'
          : snapshot.state === 'Pulling'
            ? 'taut'
            : 'hidden';
    return this.#frame;
  }

  #writeCurrentTarget(snapshot: PlayerActionSnapshot): PresentedGrappleTarget | null {
    const truth = resolveGrapplePresentationTruth(snapshot.state);
    if (truth === 'hidden') return null;
    if (truth === 'locked') {
      if (
        snapshot.lockedTargetId === null
        || snapshot.lockedTargetKind === null
        || snapshot.lockedSocket === null
      ) return null;
      this.#currentTarget.kind = snapshot.lockedTargetKind;
      this.#currentTarget.id = snapshot.lockedTargetId;
      this.#currentTarget.digest = snapshot.lockedTargetDigest;
      this.#currentTarget.socket = snapshot.lockedSocket;
      this.#currentTarget.landing = snapshot.lockedTargetKind === 'fixed-anchor'
        ? snapshot.lockedLanding
        : null;
      return this.#currentTarget;
    }
    if (
      snapshot.combatSelection.eligible
      && snapshot.combatSelection.targetId !== null
      && snapshot.combatSelection.definition !== null
    ) {
      this.#currentTarget.kind = 'fixed-combat-socket';
      this.#currentTarget.id = snapshot.combatSelection.targetId;
      this.#currentTarget.digest = snapshot.combatSelection.targetDigest;
      this.#currentTarget.socket = snapshot.combatSelection.definition.socket;
      this.#currentTarget.landing = null;
      return this.#currentTarget;
    }
    const anchor = snapshot.selection.selected;
    if (anchor === null) return null;
    this.#currentTarget.kind = 'fixed-anchor';
    this.#currentTarget.id = anchor.anchorId;
    this.#currentTarget.digest = anchor.anchor.expectedDigest;
    this.#currentTarget.socket = anchor.anchor.definition.socket;
    this.#currentTarget.landing = anchor.anchor.definition.landing;
    return this.#currentTarget;
  }
}

/**
 * One first-use line appears only when its outbound world cue can answer it.
 * Invalid input contracts that same line once for a bounded 150 ms window.
 */
export function resolveGrappleFirstUsePrompt(
  input: GrappleFirstUsePromptInput,
): GrapplePromptPresentationState {
  const actionableState = input.state === 'Grounded'
    || input.state === 'Seeking'
    || input.state === 'Firing';
  const atFirstContact = Math.hypot(
    input.player.x - input.contactPoint.x,
    input.player.z - input.contactPoint.z,
  ) <= GRAPPLE_FIRST_CONTACT_RADIUS;
  if (
    input.promptSeen
    || !actionableState
    || !atFirstContact
    || !input.outboundResident
    || !input.outboundVisible
  ) return 'hidden';
  if (input.selectedAnchorId === input.outboundAnchorId) return 'valid';
  if (
    input.state === 'Seeking'
    && input.invalidHoldSeconds >= 0.15
    && input.invalidHoldSeconds < 0.3
  ) return 'invalid';
  return 'visible';
}
