import type { LiveEncounterEvidence } from './EncounterResidentEvidence.ts';

/** Shares one inspected resident encounter snapshot until WorldView changes. */
export class EncounterResidentEvidenceCache {
  private revision = -1;
  private expectedIdentity = '';
  private evidence: LiveEncounterEvidence | null = null;

  get(
    revision: number,
    build: () => LiveEncounterEvidence,
    expected: Readonly<{ id: string; digest: string }> | null = null,
  ): LiveEncounterEvidence {
    if (!Number.isInteger(revision) || revision < 0) {
      throw new RangeError(`Encounter evidence revision must be a nonnegative integer, received ${revision}`);
    }
    const expectedIdentity = expected === null ? '' : `${expected.id}\u0000${expected.digest}`;
    if (
      this.evidence === null
      || this.revision !== revision
      || this.expectedIdentity !== expectedIdentity
    ) {
      this.evidence = build();
      this.revision = revision;
      this.expectedIdentity = expectedIdentity;
    }
    return this.evidence;
  }
}
