import type { ArchiveFirstNightDefinition } from '../world/archiveFirstNight.ts';
import { CHUNK_SIZE, chunkKey } from '../world/index.ts';
import type { ResidentArchiveFirstNightEvidence } from './WorldView.ts';

export interface ArchiveFirstNightIntegrityEvidence {
  readonly inspectedRecordCount: number;
  readonly duplicateCount: number;
  readonly missingCount: number;
  readonly sourceOwnershipMismatchCount: number;
  readonly definitionMismatchCount: number;
  readonly metadataDigestMismatchCount: number;
  readonly geometryDigestMismatchCount: number;
  readonly transformMismatchCount: number;
}

export interface LiveArchiveFirstNightEvidence<
  TDefinition extends ArchiveFirstNightDefinition = ArchiveFirstNightDefinition,
> {
  readonly definition: TDefinition | null;
  readonly integrity: ArchiveFirstNightIntegrityEvidence;
}

/**
 * Validates one requested Slice 3A identity. Ward Ember and Threshold facts can
 * legitimately share an owner mesh with First Night, so unrelated identities
 * are ignored instead of making the requested record depend on array order.
 */
export function inspectResidentArchiveFirstNightDefinition<
  TDefinition extends ArchiveFirstNightDefinition,
>(
  records: readonly ResidentArchiveFirstNightEvidence[],
  residentKeys: readonly string[],
  expected: TDefinition,
): LiveArchiveFirstNightEvidence<TDefinition> {
  const expectedOwnerKey = chunkKey(expected.ownerChunk);
  const ownerResident = residentKeys.includes(expectedOwnerKey);
  const scoped = records.filter((record) => record.definition.id === expected.id);
  let sourceOwnershipMismatchCount = 0;
  let definitionMismatchCount = 0;
  let metadataDigestMismatchCount = 0;
  let geometryDigestMismatchCount = 0;
  let transformMismatchCount = 0;
  let soleValid: TDefinition | null = null;

  for (const record of scoped) {
    const ownershipValid = record.sourceChunkKey === expectedOwnerKey
      && record.meshChunkKey === expectedOwnerKey
      && record.geometryChunkKey === expectedOwnerKey;
    if (!ownershipValid) sourceOwnershipMismatchCount += 1;

    const transformValid = record.meshOrigin.x === expected.ownerChunk.x * CHUNK_SIZE
      && record.meshOrigin.y === 0
      && record.meshOrigin.z === expected.ownerChunk.z * CHUNK_SIZE;
    if (!transformValid) transformMismatchCount += 1;

    const definitionValid = JSON.stringify(record.definition) === JSON.stringify(expected);
    if (!definitionValid) definitionMismatchCount += 1;

    const metadataValid = record.metadataDigest === expected.digest
      && record.definition.digest === expected.digest;
    if (!metadataValid) metadataDigestMismatchCount += 1;

    const geometryValid = typeof record.geometryDigest === 'string'
      && record.geometryDigest.length > 0
      && record.geometryDigest === record.registeredGeometryDigest;
    if (!geometryValid) geometryDigestMismatchCount += 1;

    if (
      ownershipValid
      && transformValid
      && definitionValid
      && metadataValid
      && geometryValid
    ) {
      soleValid = record.definition as TDefinition;
    }
  }

  const duplicateCount = Math.max(0, scoped.length - 1);
  const missingCount = ownerResident && scoped.length === 0 ? 1 : 0;
  const clean = scoped.length === 1
    && duplicateCount === 0
    && missingCount === 0
    && sourceOwnershipMismatchCount === 0
    && definitionMismatchCount === 0
    && metadataDigestMismatchCount === 0
    && geometryDigestMismatchCount === 0
    && transformMismatchCount === 0;

  return Object.freeze({
    definition: clean ? soleValid : null,
    integrity: Object.freeze({
      inspectedRecordCount: scoped.length,
      duplicateCount,
      missingCount,
      sourceOwnershipMismatchCount,
      definitionMismatchCount,
      metadataDigestMismatchCount,
      geometryDigestMismatchCount,
      transformMismatchCount,
    }),
  });
}
