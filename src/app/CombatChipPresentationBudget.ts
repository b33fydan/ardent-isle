export const FIRST_NIGHT_CHIP_ACTIVE_LIMIT = 8;
export const FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT = 4;

export const FIRST_NIGHT_PULSE_CHIP_COUNTS = Object.freeze({
  source: 2,
  target: 2,
} as const);

export interface CombatChipPresentationBudgetInput {
  readonly encounterKind: 'cinder' | 'first-night' | null;
  readonly pulsePresentationUpdates: number;
  readonly events: readonly Readonly<{ kind: string }>[];
}

/** Null keeps the inherited Cinder/full-capacity presentation unchanged. */
export function resolveCombatChipActiveLimit(
  input: CombatChipPresentationBudgetInput,
): number | null {
  if (input.encounterKind !== 'first-night') return null;
  const pulseActive = input.pulsePresentationUpdates > 0
    || input.events.some((event) => event.kind === 'grounding-pulse');
  return pulseActive
    ? FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT
    : FIRST_NIGHT_CHIP_ACTIVE_LIMIT;
}
