import type { ArchiveCyclePhase } from './ArchiveFirstNightPersistence.ts';

export interface CyclePresentationInput {
  readonly phase: ArchiveCyclePhase;
  readonly phaseUpdate: number;
}

/** JSON-safe values consumed by the existing background, fog, and light rig. */
export interface CyclePresentationFrame {
  readonly phase: ArchiveCyclePhase;
  readonly duskBlend: number;
  readonly nightBlend: number;
  readonly dawnBlend: number;
  readonly background: number;
  readonly fog: number;
  readonly keyColor: number;
  readonly keyIntensity: number;
  readonly fillColor: number;
  readonly fillIntensity: number;
  readonly ambientIntensity: number;
  readonly backdropEmissiveScale: number;
}

const DAY = Object.freeze({
  background: 0x194447,
  fog: 0x194447,
  keyColor: 0xffd3a2,
  keyIntensity: 2.65,
  fillColor: 0x88afba,
  fillIntensity: 1.2,
  ambientIntensity: 1.45,
  backdropEmissiveScale: 1,
});

const NIGHT = Object.freeze({
  background: 0x102a2e,
  fog: 0x18373b,
  keyColor: 0xf1bd58,
  keyIntensity: 2.15,
  fillColor: 0x79a7b7,
  fillIntensity: 1.42,
  ambientIntensity: 1.12,
  backdropEmissiveScale: 0.72,
});

const FIRST_DAWN = Object.freeze({
  background: 0x2f6862,
  fog: 0x315f5b,
  keyColor: 0xffdaa5,
  keyIntensity: 2.9,
  fillColor: 0x9bc4c1,
  fillIntensity: 1.3,
  ambientIntensity: 1.58,
  backdropEmissiveScale: 1.08,
});

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lerp(left: number, right: number, amount: number): number {
  return left + (right - left) * amount;
}

function mixColor(left: number, right: number, amount: number): number {
  const lr = (left >>> 16) & 0xff;
  const lg = (left >>> 8) & 0xff;
  const lb = left & 0xff;
  const rr = (right >>> 16) & 0xff;
  const rg = (right >>> 8) & 0xff;
  const rb = right & 0xff;
  return (
    (Math.round(lerp(lr, rr, amount)) << 16)
    | (Math.round(lerp(lg, rg, amount)) << 8)
    | Math.round(lerp(lb, rb, amount))
  );
}

function validateUpdate(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('Cycle presentation phaseUpdate must be a nonnegative safe integer');
  }
  return value;
}

/**
 * Fixed-update-only presentation truth. It never samples render delta, wall
 * clock, or audio time, so pause/reload semantics remain owned by the cycle.
 */
export function resolveCyclePresentation(
  input: CyclePresentationInput,
): CyclePresentationFrame {
  const update = validateUpdate(input.phaseUpdate);
  const duskBlend = input.phase === 'day'
    ? 0
    : input.phase === 'dusk-return'
      ? clamp01(update / 240)
      : 1;
  const nightBlend = input.phase === 'night'
    ? 1
    : input.phase === 'first-dawn'
      ? 1 - clamp01(update / 240)
      : input.phase === 'dusk-arming'
        ? clamp01(update / 480)
        : 0;
  const dawnBlend = input.phase === 'first-dawn' ? clamp01(update / 240) : 0;

  const duskNightAmount = clamp01(Math.max(nightBlend, duskBlend * 0.42));
  const backgroundBeforeDawn = mixColor(DAY.background, NIGHT.background, duskNightAmount);
  const fogBeforeDawn = mixColor(DAY.fog, NIGHT.fog, duskNightAmount);
  const keyBeforeDawn = mixColor(DAY.keyColor, NIGHT.keyColor, duskNightAmount);
  const fillBeforeDawn = mixColor(DAY.fillColor, NIGHT.fillColor, duskNightAmount);

  return Object.freeze({
    phase: input.phase,
    duskBlend,
    nightBlend,
    dawnBlend,
    background: mixColor(backgroundBeforeDawn, FIRST_DAWN.background, dawnBlend),
    fog: mixColor(fogBeforeDawn, FIRST_DAWN.fog, dawnBlend),
    keyColor: mixColor(keyBeforeDawn, FIRST_DAWN.keyColor, dawnBlend),
    keyIntensity: lerp(
      lerp(DAY.keyIntensity, NIGHT.keyIntensity, duskNightAmount),
      FIRST_DAWN.keyIntensity,
      dawnBlend,
    ),
    fillColor: mixColor(fillBeforeDawn, FIRST_DAWN.fillColor, dawnBlend),
    fillIntensity: lerp(
      lerp(DAY.fillIntensity, NIGHT.fillIntensity, duskNightAmount),
      FIRST_DAWN.fillIntensity,
      dawnBlend,
    ),
    ambientIntensity: lerp(
      lerp(DAY.ambientIntensity, NIGHT.ambientIntensity, duskNightAmount),
      FIRST_DAWN.ambientIntensity,
      dawnBlend,
    ),
    backdropEmissiveScale: lerp(
      lerp(DAY.backdropEmissiveScale, NIGHT.backdropEmissiveScale, duskNightAmount),
      FIRST_DAWN.backdropEmissiveScale,
      dawnBlend,
    ),
  });
}
