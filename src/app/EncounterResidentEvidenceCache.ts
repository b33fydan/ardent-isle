import type { LiveEncounterEvidence } from './EncounterResidentEvidence.ts';

/** Shares one inspected resident encounter snapshot until WorldView changes. */
export class EncounterResidentEvidenceCache {
  private revision = -1;
  private evidence: LiveEncounterEvidence | null = null;

  get(revision: number, build: () => LiveEncounterEvidence): LiveEncounterEvidence {
    if (!Number.isInteger(revision) || revision < 0) {
      throw new RangeError(`Encounter evidence revision must be a nonnegative integer, received ${revision}`);
    }
    if (this.evidence === null || this.revision !== revision) {
      this.evidence = build();
      this.revision = revision;
    }
    return this.evidence;
  }
}
