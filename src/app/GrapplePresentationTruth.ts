import type { PlayerActionSnapshot, PlayerActionState } from '../player/action/index.ts';

export type GrapplePresentationTruth = 'dynamic' | 'locked' | 'hidden';
export type GrapplePromptPresentationState = 'hidden' | 'visible' | 'valid' | 'invalid';

export const GRAPPLE_FIRST_CONTACT_RADIUS = 9;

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
  const truth = resolveGrapplePresentationTruth(snapshot.state);
  if (truth === 'dynamic') return snapshot.selection.selected?.anchorId ?? null;
  if (truth === 'locked') return snapshot.lockedTargetId;
  return null;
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
