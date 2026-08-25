import {
  CHUNK_SIZE,
  CINDER_ROAD_ENCOUNTER,
  chunkKey,
} from '../world/index.ts';
import type { GroundedEncounterDefinition } from '../combat/types.ts';
import type { ResidentEncounterEvidence } from './WorldView.ts';

export interface EncounterIntegrityEvidence {
  readonly inspectedRecordCount: number;
  readonly duplicateCount: number;
  readonly missingCount: number;
  readonly sourceOwnershipMismatchCount: number;
  readonly definitionMismatchCount: number;
  readonly metadataDigestMismatchCount: number;
  readonly geometryDigestMismatchCount: number;
  readonly transformMismatchCount: number;
}

export interface LiveEncounterEvidence {
  /** Selectable only when the uniquely owned resident record is wholly valid. */
  readonly definition: GroundedEncounterDefinition | null;
  readonly integrity: EncounterIntegrityEvidence;
}

/**
 * Validates worker-produced encounter metadata against authored authority.
 * Invalid records remain counted and are quarantined instead of being repaired
 * or chosen by load order. No live Three.js object crosses this seam.
 */
export function inspectResidentEncounters(
  records: readonly ResidentEncounterEvidence[],
  residentKeys: readonly string[],
  expected: GroundedEncounterDefinition = CINDER_ROAD_ENCOUNTER,
): LiveEncounterEvidence {
  const expectedOwnerKey = chunkKey(expected.ownerChunk);
  const ownerResident = residentKeys.includes(expectedOwnerKey);
  let observedExpectedCount = 0;
  let sourceOwnershipMismatchCount = 0;
  let definitionMismatchCount = 0;
  let metadataDigestMismatchCount = 0;
  let geometryDigestMismatchCount = 0;
  let transformMismatchCount = 0;
  let soleValid: GroundedEncounterDefinition | null = null;

  // Another valid encounter may be resident at the same time. Scope integrity
  // to the requested identity while still catching a wrong-ID record carried
  // by the requested owner mesh.
  const scopedRecords = records.filter((record) => (
    record.definition.id === expected.id
    || record.sourceChunkKey === expectedOwnerKey
  ));

  for (const record of scopedRecords) {
    if (record.definition.id === expected.id) observedExpectedCount += 1;
    const expectedOriginX = expected.ownerChunk.x * CHUNK_SIZE;
    const expectedOriginZ = expected.ownerChunk.z * CHUNK_SIZE;
    const ownershipValid = record.definition.id === expected.id
      && record.sourceChunkKey === expectedOwnerKey
      && record.meshChunkKey === expectedOwnerKey
      && record.geometryChunkKey === expectedOwnerKey;
    if (!ownershipValid) sourceOwnershipMismatchCount += 1;

    const transformValid = record.meshOrigin.x === expectedOriginX
      && record.meshOrigin.y === 0
      && record.meshOrigin.z === expectedOriginZ;
    if (!transformValid) transformMismatchCount += 1;

    const definitionValid = canonicalEncounter(record.definition) === canonicalEncounter(expected);
    if (!definitionValid) definitionMismatchCount += 1;

    const metadataValid = record.metadataDigest === expected.digest
      && record.definition.digest === expected.digest;
    if (!metadataValid) metadataDigestMismatchCount += 1;

    const geometryValid = typeof record.geometryDigest === 'string'
      && record.geometryDigest.length > 0
      && record.geometryDigest === record.registeredGeometryDigest;
    if (!geometryValid) geometryDigestMismatchCount += 1;

    if (ownershipValid && transformValid && definitionValid && metadataValid && geometryValid) {
      soleValid = record.definition;
    }
  }

  const duplicateCount = Math.max(0, observedExpectedCount - 1);
  const missingCount = ownerResident && observedExpectedCount === 0 ? 1 : 0;
  const clean = scopedRecords.length === 1
    && observedExpectedCount === 1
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
      inspectedRecordCount: scopedRecords.length,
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

function canonicalEncounter(definition: GroundedEncounterDefinition): string {
  return JSON.stringify(definition);
}
