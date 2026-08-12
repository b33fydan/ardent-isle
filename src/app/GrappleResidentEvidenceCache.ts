import type { LiveGrappleAnchorIndexEvidence } from './GrappleResidentEvidence.ts';
import type { GrappleAnchorDefinition } from '../world/index.ts';

export interface CachedGrappleResidentEvidence extends LiveGrappleAnchorIndexEvidence {
  readonly viewDefinitions: readonly GrappleAnchorDefinition[];
}

/**
 * Resident anchor evidence changes only when WorldView adds or removes a live
 * resident mesh. A monotonic world revision lets all consumers share one exact
 * inspected snapshot without weakening ownership, digest, or residency checks.
 */
export class GrappleResidentEvidenceCache {
  private revision = -1;
  private evidence: CachedGrappleResidentEvidence | null = null;

  get(
    revision: number,
    build: () => CachedGrappleResidentEvidence,
  ): CachedGrappleResidentEvidence {
    if (!Number.isInteger(revision) || revision < 0) {
      throw new RangeError(`Grapple evidence revision must be a nonnegative integer, received ${revision}`);
    }
    if (this.evidence === null || this.revision !== revision) {
      this.evidence = build();
      this.revision = revision;
    }
    return this.evidence;
  }
}
