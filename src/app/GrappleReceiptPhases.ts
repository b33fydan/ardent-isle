import type { GrappleReceiptPhase } from '../perf/GrappleReceiptLedger.ts';
import type { PlayerActionState } from '../player/action/index.ts';

function actionStateToReceiptPhases(
  state: PlayerActionState,
  previous: PlayerActionState,
): GrappleReceiptPhase[] {
  switch (state) {
    case 'Seeking': return ['seeking'];
    case 'Firing': return ['fire'];
    case 'Pulling': return previous === 'Firing' ? ['latch', 'pull'] : ['pull'];
    case 'Landing': return ['landing'];
    case 'Falling': return ['fall'];
    case 'Recovering': return ['recovery'];
    case 'Grounded':
    case 'AttackWindup':
    case 'AttackActive':
    case 'AttackRecovery':
    case 'Dodging':
    case 'Hitstun':
      return [];
  }
}

/**
 * Maps one production update to receipt phases. `release` means the tether
 * detached, not merely that a device button rose: a successful pull therefore
 * records release with Pulling -> Landing, while a later Space/R2-up during the
 * landing pose remains only an input sample.
 */
export function resolveGrappleReceiptPhases(
  state: PlayerActionState,
  previous: PlayerActionState,
  inputReleased: boolean,
): GrappleReceiptPhase[] {
  const phases = previous !== state
    ? actionStateToReceiptPhases(state, previous)
    : [];
  const tetherDetached = (
    ['Firing', 'Pulling'].includes(previous)
    && !['Firing', 'Pulling'].includes(state)
  );
  const relevantInputRelease = inputReleased && previous !== 'Landing';
  if ((tetherDetached || relevantInputRelease) && !phases.includes('release')) {
    phases.unshift('release');
  }
  return phases;
}
