import {
  ENCOUNTER_TIMING,
  type CombatEvent,
  type CombatSocketDefinition,
  type CombatThreatSnapshot,
  type DirectionalHitVolume,
  type EnemyRuntimeSnapshot,
  type GroundedEncounterSnapshot,
} from '../combat/index.ts';

export interface CombatWardPresentationWindow {
  readonly firstUpdate: 6;
  readonly lastUpdate: 35;
  readonly currentUpdate: number;
  readonly open: boolean;
}

export interface CombatPresentationFrame {
  readonly enemy: EnemyRuntimeSnapshot;
  readonly combatSocket: CombatSocketDefinition | null;
  readonly enemyAttackHitVolume: DirectionalHitVolume | null;
  readonly wardWindow: CombatWardPresentationWindow | null;
}

/**
 * Resolves one fixed-update presentation frame from the same pre-commit truth
 * that targeting consumed. Ordinary phase counters therefore cannot expose a
 * post-commit pose beside a pre-commit ward. Explicit state-changing events
 * (aggro, damage, interrupt, reset, defeat) present their committed result in
 * the update that emitted them.
 */
export function resolveCombatPresentationFrame(
  threat: CombatThreatSnapshot,
  committed: GroundedEncounterSnapshot,
  events: readonly CombatEvent[],
): CombatPresentationFrame {
  const presentsCommittedMutation = events.some((event) => (
    event.kind === 'enemy-phase-changed'
    || event.kind === 'enemy-damaged'
    || event.kind === 'grapple-interrupt'
    || event.kind === 'enemy-defeated'
    || event.kind === 'encounter-reset'
  ));
  const enemy = presentsCommittedMutation ? committed.enemy : threat.enemy;
  const combatSocket = presentsCommittedMutation
    ? committed.combatSocket
    : threat.combatSocket;
  const wardWindow = enemy.phase === 'Telegraph'
    ? Object.freeze({
        firstUpdate: ENCOUNTER_TIMING.wardWindowFirstUpdate,
        lastUpdate: ENCOUNTER_TIMING.wardWindowLastUpdate,
        currentUpdate: enemy.phaseUpdate,
        open: combatSocket !== null,
      })
    : null;

  return Object.freeze({
    enemy,
    combatSocket,
    // Contact truth remains observable on Active update 2 even after the
    // encounter consumes its one hit/miss/invulnerability result.
    enemyAttackHitVolume: threat.enemyContact?.volume ?? null,
    wardWindow,
  });
}
