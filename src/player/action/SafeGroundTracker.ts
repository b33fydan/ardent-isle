export interface PlainPoint3 { readonly x: number; readonly y: number; readonly z: number }

export interface SupportSample {
  readonly supported: boolean;
  readonly groundY: number;
  readonly clear: boolean;
  readonly inRecovery: boolean;
}

export class SafeGroundTracker {
  private stableUpdates = 0;
  private safe: PlainPoint3;
  private readonly requiredUpdates: number;

  constructor(initial: PlainPoint3, requiredUpdates = 12) {
    this.safe = freezePoint(initial);
    this.requiredUpdates = requiredUpdates;
  }

  update(position: PlainPoint3, support: SupportSample): void {
    if (!support.supported || !support.clear || support.inRecovery) {
      this.stableUpdates = 0;
      return;
    }
    this.stableUpdates += 1;
    if (this.stableUpdates >= this.requiredUpdates) {
      this.safe = freezePoint({ x: position.x, y: support.groundY, z: position.z });
      this.stableUpdates = this.requiredUpdates;
    }
  }

  resetProgress(): void { this.stableUpdates = 0; }
  reset(point: PlainPoint3): void {
    this.safe = freezePoint(point);
    this.stableUpdates = 0;
  }
  get point(): PlainPoint3 { return this.safe; }
  get contiguousUpdates(): number { return this.stableUpdates; }
}

function freezePoint(value: PlainPoint3): PlainPoint3 {
  return Object.freeze({ x: value.x, y: value.y, z: value.z });
}
