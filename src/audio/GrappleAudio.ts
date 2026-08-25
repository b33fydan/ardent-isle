export type GrappleAudioEvent =
  | 'candidate-valid'
  | 'invalid'
  | 'fire'
  | 'latch'
  | 'release'
  | 'landing'
  | 'recovery';

export type CombatAudioEvent =
  | 'telegraph'
  | 'attack'
  | 'hit'
  | 'dodge'
  | 'ward-block'
  | 'interrupt'
  | 'defeat';

export type CombatAudioCueToken = string | number;

export type ArchiveAudioEvent =
  | 'collect'
  | 'dusk'
  | 'placement'
  | 'pulse'
  | 'night-threat'
  | 'first-dawn';

export type ArchiveAudioCueToken = string | number;

interface ToneShape {
  readonly frequency: number;
  readonly endFrequency: number;
  readonly duration: number;
  readonly gain: number;
  readonly type: OscillatorType;
}

export interface GrappleAudioTransition {
  readonly tensionActive: boolean;
  readonly detached: boolean;
}

export type GrappleAudioContextFactory = () => AudioContext | null;

const GRAPPLE_TONES: Readonly<Record<GrappleAudioEvent, ToneShape>> = Object.freeze({
  'candidate-valid': { frequency: 510, endFrequency: 620, duration: 0.075, gain: 0.025, type: 'sine' },
  invalid: { frequency: 145, endFrequency: 110, duration: 0.11, gain: 0.022, type: 'triangle' },
  fire: { frequency: 235, endFrequency: 590, duration: 0.09, gain: 0.035, type: 'square' },
  latch: { frequency: 720, endFrequency: 420, duration: 0.12, gain: 0.04, type: 'triangle' },
  release: { frequency: 330, endFrequency: 170, duration: 0.09, gain: 0.025, type: 'sine' },
  landing: { frequency: 120, endFrequency: 78, duration: 0.16, gain: 0.045, type: 'triangle' },
  recovery: { frequency: 180, endFrequency: 390, duration: 0.24, gain: 0.03, type: 'sine' },
});

const COMBAT_TONES: Readonly<Record<CombatAudioEvent, ToneShape>> = Object.freeze({
  telegraph: { frequency: 176, endFrequency: 244, duration: 0.18, gain: 0.025, type: 'triangle' },
  attack: { frequency: 286, endFrequency: 118, duration: 0.095, gain: 0.034, type: 'sawtooth' },
  hit: { frequency: 104, endFrequency: 58, duration: 0.085, gain: 0.048, type: 'square' },
  dodge: { frequency: 468, endFrequency: 268, duration: 0.07, gain: 0.021, type: 'sine' },
  'ward-block': { frequency: 792, endFrequency: 336, duration: 0.13, gain: 0.032, type: 'square' },
  interrupt: { frequency: 646, endFrequency: 142, duration: 0.19, gain: 0.043, type: 'triangle' },
  defeat: { frequency: 154, endFrequency: 52, duration: 0.29, gain: 0.044, type: 'triangle' },
});

const ARCHIVE_TONES: Readonly<Record<ArchiveAudioEvent, ToneShape>> = Object.freeze({
  collect: { frequency: 420, endFrequency: 780, duration: 0.16, gain: 0.030, type: 'triangle' },
  dusk: { frequency: 232, endFrequency: 164, duration: 0.28, gain: 0.020, type: 'sine' },
  placement: { frequency: 118, endFrequency: 362, duration: 0.24, gain: 0.038, type: 'square' },
  pulse: { frequency: 704, endFrequency: 196, duration: 0.21, gain: 0.040, type: 'triangle' },
  'night-threat': { frequency: 142, endFrequency: 92, duration: 0.31, gain: 0.030, type: 'sawtooth' },
  'first-dawn': { frequency: 294, endFrequency: 628, duration: 0.36, gain: 0.030, type: 'sine' },
});

/** Firing and Pulling own the audible cable; Seeking is only a visual preview. */
export function resolveGrappleAudioTransition(
  previousState: string,
  currentState: string,
): GrappleAudioTransition {
  const previousOwnsTether = previousState === 'Firing' || previousState === 'Pulling';
  const currentOwnsTether = currentState === 'Firing' || currentState === 'Pulling';
  return Object.freeze({
    tensionActive: currentState === 'Pulling',
    detached: previousOwnsTether && !currentOwnsTether,
  });
}

/**
 * Tiny local Web Audio event voice. It is presentation only: failure to create
 * or resume an AudioContext never changes action timing or target truth.
 */
export class GrappleAudio {
  private readonly contextFactory: GrappleAudioContextFactory;
  private context: AudioContext | null = null;
  private actionBus: GainNode | null = null;
  private muted = false;
  private combatUnlocked = false;
  private readonly combatCueTokens = new Map<CombatAudioEvent, CombatAudioCueToken>();
  private readonly archiveCueTokens = new Map<ArchiveAudioEvent, ArchiveAudioCueToken>();
  private tensionRequested = false;
  private tensionOscillator: OscillatorNode | null = null;
  private tensionGain: GainNode | null = null;

  constructor(contextFactory: GrappleAudioContextFactory = createBrowserAudioContext) {
    this.contextFactory = contextFactory;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncActionBusGain();
    if (muted) this.stopTensionVoice();
    else if (this.tensionRequested) this.startTensionVoice();
  }

  unlock(): void {
    this.combatUnlocked = true;
    const context = this.getContext();
    if (context?.state === 'suspended') void context.resume().catch(() => undefined);
  }

  play(event: GrappleAudioEvent): void {
    if (this.muted) return;
    this.playTone(GRAPPLE_TONES[event]);
  }

  /**
   * Play one combat cue through the already-unlocked local action bus.
   *
   * Callers pass the event/sequence identity as cueToken. Repeated render-frame
   * observations of the same truth are consumed once, including while muted,
   * so unmuting cannot replay stale gameplay feedback.
   */
  playCombat(event: CombatAudioEvent, cueToken: CombatAudioCueToken): void {
    if (Object.is(this.combatCueTokens.get(event), cueToken)) return;
    this.combatCueTokens.set(event, cueToken);
    if (!this.combatUnlocked || this.muted) return;
    this.playTone(COMBAT_TONES[event]);
  }

  /** One local, idempotent cue for each committed Archive-loop event. */
  playArchive(event: ArchiveAudioEvent, cueToken: ArchiveAudioCueToken): void {
    if (Object.is(this.archiveCueTokens.get(event), cueToken)) return;
    this.archiveCueTokens.set(event, cueToken);
    if (!this.combatUnlocked || this.muted) return;
    this.playTone(ARCHIVE_TONES[event]);
  }

  private playTone(shape: ToneShape): void {
    const context = this.getContext();
    const actionBus = this.actionBus;
    if (!context || !actionBus || context.state !== 'running') return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = shape.type;
    oscillator.frequency.setValueAtTime(shape.frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(shape.endFrequency, now + shape.duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(shape.gain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + shape.duration);
    oscillator.connect(gain).connect(actionBus);
    oscillator.start(now);
    oscillator.stop(now + shape.duration + 0.02);
  }

  /** Presentation-only loop synchronization. It never feeds action timing or truth. */
  setTensionActive(active: boolean): void {
    this.tensionRequested = active;
    if (active && !this.muted) this.startTensionVoice();
    else this.stopTensionVoice();
  }

  dispose(): void {
    this.tensionRequested = false;
    this.stopTensionVoice();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null;
    this.actionBus = null;
    this.combatUnlocked = false;
    this.combatCueTokens.clear();
    this.archiveCueTokens.clear();
  }

  private getContext(): AudioContext | null {
    if (this.context) return this.context;
    try {
      const context = this.contextFactory();
      if (!context) return null;
      const actionBus = context.createGain();
      actionBus.gain.setValueAtTime(this.muted ? 0 : 1, context.currentTime);
      actionBus.connect(context.destination);
      this.context = context;
      this.actionBus = actionBus;
      return context;
    } catch {
      return null;
    }
  }

  private startTensionVoice(): void {
    if (this.tensionOscillator) return;
    const context = this.getContext();
    const actionBus = this.actionBus;
    if (!context || !actionBus || context.state !== 'running') return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(92, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.012, now + 0.045);
    oscillator.connect(gain).connect(actionBus);
    oscillator.start(now);
    this.tensionOscillator = oscillator;
    this.tensionGain = gain;
  }

  private stopTensionVoice(): void {
    const oscillator = this.tensionOscillator;
    const gain = this.tensionGain;
    if (!oscillator || !gain || !this.context) return;
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
    oscillator.stop(now + 0.05);
    this.tensionOscillator = null;
    this.tensionGain = null;
  }

  private syncActionBusGain(): void {
    if (!this.context || !this.actionBus) return;
    const now = this.context.currentTime;
    this.actionBus.gain.cancelScheduledValues(now);
    this.actionBus.gain.setValueAtTime(this.muted ? 0 : 1, now);
  }
}

function createBrowserAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Constructor = window.AudioContext;
  return Constructor ? new Constructor({ latencyHint: 'interactive' }) : null;
}
