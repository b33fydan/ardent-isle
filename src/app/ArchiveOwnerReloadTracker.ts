export type ArchiveOwnerResourceState = 'locked' | 'available' | 'carried' | 'spent';

export interface ArchiveOwnerResidencyObservation {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly resourceState: ArchiveOwnerResourceState;
  readonly ownerResident: boolean;
  readonly stateDigest: string;
}

export interface ArchiveOwnerReloadComparison {
  readonly fixedUpdate: number;
  readonly timestampMs: number;
  readonly beforeUnload: string;
  readonly afterReload: string;
  readonly equal: boolean;
}

type TrackingState = 'waiting-for-carried-owner' | 'owner-resident' | 'owner-unloaded' | 'complete';

/**
 * Observes one production page session without owning streaming or archive
 * state. Evidence arms only after the carried Ember and its authored owner have
 * both been resident, then closes on the first real unload/reload pair.
 */
export class ArchiveOwnerReloadTracker {
  private state: TrackingState = 'waiting-for-carried-owner';
  private lastResidentDigest: string | null = null;
  private beforeUnloadDigest: string | null = null;

  observe(input: ArchiveOwnerResidencyObservation): ArchiveOwnerReloadComparison | null {
    assertObservation(input);
    if (this.state === 'complete') return null;

    if (this.state === 'waiting-for-carried-owner') {
      if (input.resourceState === 'carried' && input.ownerResident) {
        this.lastResidentDigest = input.stateDigest;
        this.state = 'owner-resident';
      }
      return null;
    }

    if (this.state === 'owner-resident') {
      if (input.ownerResident) {
        this.lastResidentDigest = input.stateDigest;
        return null;
      }
      if (this.lastResidentDigest === null) {
        throw new Error('Archive owner reload tracker lost its resident digest');
      }
      this.beforeUnloadDigest = this.lastResidentDigest;
      this.state = 'owner-unloaded';
      return null;
    }

    if (!input.ownerResident) return null;
    const beforeUnload = this.beforeUnloadDigest;
    if (beforeUnload === null) throw new Error('Archive owner reload tracker lost its unload digest');
    this.state = 'complete';
    return Object.freeze({
      fixedUpdate: input.fixedUpdate,
      timestampMs: input.timestampMs,
      beforeUnload,
      afterReload: input.stateDigest,
      equal: beforeUnload === input.stateDigest,
    });
  }
}

function assertObservation(input: ArchiveOwnerResidencyObservation): void {
  if (!Number.isInteger(input.fixedUpdate) || input.fixedUpdate < 0) {
    throw new RangeError('Archive owner observation fixed update must be a non-negative integer');
  }
  if (!Number.isFinite(input.timestampMs)) {
    throw new TypeError('Archive owner observation timestamp must be finite');
  }
  if (!input.stateDigest.trim()) {
    throw new TypeError('Archive owner observation state digest cannot be empty');
  }
}
