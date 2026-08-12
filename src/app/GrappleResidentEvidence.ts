import {
  buildGrappleAnchorIndex,
  grappleAnchorDigest,
  type GrappleAnchorIndexSnapshot,
  type GrappleAnchorRecord,
} from '../grapple/index.ts';
import {
  CHUNK_SIZE,
  RETRIEVAL_SPAN,
  chunkKey,
  worldToChunk,
  type GrappleAnchorDefinition,
} from '../world/index.ts';
import type { ResidentGrappleAnchorEvidence } from './WorldView.ts';

export interface GrappleAnchorIntegrityEvidence {
  readonly inspectedRecordCount: number;
  readonly duplicateCount: number;
  readonly sourceOwnershipMismatchCount: number;
  readonly definitionMismatchCount: number;
  readonly digestMismatchCount: number;
  readonly residencyMismatchCount: number;
  /**
   * Compatibility umbrella for the four mismatch categories above. Duplicate
   * IDs remain separate because they are cardinality failures, not transforms.
   */
  readonly transformMismatchCount: number;
}

export interface LiveGrappleAnchorIndexEvidence {
  readonly index: GrappleAnchorIndexSnapshot;
  readonly integrity: GrappleAnchorIntegrityEvidence;
}

/**
 * Turns worker-produced metadata from live resident chunk meshes into the only
 * anchor records target selection may consume. Authoritative route facts are
 * used as the expected descriptor; observed transforms/digests and both
 * endpoint residencies are retained as independently falsifiable evidence.
 */
export function inspectResidentGrappleAnchors(
  records: readonly ResidentGrappleAnchorEvidence[],
  residentKeys: readonly string[],
  expectedDefinitions: readonly GrappleAnchorDefinition[] = RETRIEVAL_SPAN.anchors,
): LiveGrappleAnchorIndexEvidence {
  const resident = new Set(residentKeys);
  const expectedById = new Map(expectedDefinitions.map((definition) => [definition.id, definition]));
  const observedCounts = new Map<string, number>();
  const selectableRecords: GrappleAnchorRecord[] = [];
  let sourceOwnershipMismatchCount = 0;
  let definitionMismatchCount = 0;
  let digestMismatchCount = 0;
  let residencyMismatchCount = 0;

  for (const evidence of records) {
    const observed = evidence.definition;
    const expected = expectedById.get(observed.id);
    observedCounts.set(observed.id, (observedCounts.get(observed.id) ?? 0) + 1);

    const expectedOwner = expected?.ownerChunk ?? observed.ownerChunk;
    const expectedOwnerKey = chunkKey(expectedOwner);
    const expectedMeshX = expectedOwner.x * CHUNK_SIZE;
    const expectedMeshZ = expectedOwner.z * CHUNK_SIZE;
    const sourceOwnershipValid = (
      evidence.sourceChunkKey === expectedOwnerKey
      && evidence.meshChunkKey === evidence.sourceChunkKey
      && evidence.geometryChunkKey === evidence.sourceChunkKey
      && evidence.meshOrigin.x === expectedMeshX
      && evidence.meshOrigin.y === 0
      && evidence.meshOrigin.z === expectedMeshZ
    );
    if (!sourceOwnershipValid) sourceOwnershipMismatchCount += 1;

    const definitionValid = expected !== undefined
      && canonicalWorldAnchorDefinition(observed) === canonicalWorldAnchorDefinition(expected);
    if (!definitionValid) definitionMismatchCount += 1;

    const digestValid = expected !== undefined
      && observed.routeDigest === expected.routeDigest
      && typeof evidence.geometryDigest === 'string'
      && evidence.geometryDigest.length > 0
      && evidence.geometryDigest === evidence.registeredGeometryDigest;
    if (!digestValid) digestMismatchCount += 1;

    const expectedSocketChunk = chunkKey(worldToChunk(
      Math.floor(observed.socket.x),
      Math.floor(observed.socket.z),
    ));
    const expectedLandingChunk = chunkKey(worldToChunk(
      Math.floor(observed.landing.x),
      Math.floor(observed.landing.z),
    ));
    const residencyValid = (
      evidence.socketChunkKey === expectedSocketChunk
      && evidence.landingChunkKey === expectedLandingChunk
      && evidence.socketResident
      && evidence.landingResident
      && resident.has(expectedSocketChunk)
      && resident.has(expectedLandingChunk)
    );
    if (!residencyValid) residencyMismatchCount += 1;

    const observedDigest = grappleAnchorDigest(observed);
    const expectedDigest = expected
      ? grappleAnchorDigest(expected)
      : `unregistered-${observedDigest}`;
    const endpointsAvailable = sourceOwnershipValid
      && definitionValid
      && digestValid
      && residencyValid;
    selectableRecords.push(Object.freeze({
      definition: observed,
      expectedDigest,
      socketDigest: digestValid ? observedDigest : `route-${observed.routeDigest}`,
      landingDigest: digestValid ? observedDigest : `route-${observed.routeDigest}`,
      socketResident: endpointsAvailable,
      landingResident: endpointsAvailable,
    }));
  }

  for (const expected of expectedDefinitions) {
    const ownerKey = chunkKey(expected.ownerChunk);
    if (resident.has(ownerKey) && !observedCounts.has(expected.id)) {
      definitionMismatchCount += 1;
    }
  }

  const duplicateCount = [...observedCounts.values()]
    .reduce((total, count) => total + Math.max(0, count - 1), 0);
  const transformMismatchCount = sourceOwnershipMismatchCount
    + definitionMismatchCount
    + digestMismatchCount
    + residencyMismatchCount;

  return Object.freeze({
    index: buildGrappleAnchorIndex(selectableRecords),
    integrity: Object.freeze({
      inspectedRecordCount: records.length,
      duplicateCount,
      sourceOwnershipMismatchCount,
      definitionMismatchCount,
      digestMismatchCount,
      residencyMismatchCount,
      transformMismatchCount,
    }),
  });
}

function canonicalWorldAnchorDefinition(definition: GrappleAnchorDefinition): string {
  return JSON.stringify({
    id: definition.id,
    routeId: definition.routeId,
    socket: [definition.socket.x, definition.socket.y, definition.socket.z],
    landing: [definition.landing.x, definition.landing.y, definition.landing.z],
    ownerChunk: [definition.ownerChunk.x, definition.ownerChunk.z],
    maxRange: definition.maxRange,
    priority: definition.priority,
    enabled: definition.enabled,
    bracketCuboids: definition.bracketCuboids.map((cuboid) => ({
      centerOffset: [cuboid.centerOffset.x, cuboid.centerOffset.y, cuboid.centerOffset.z],
      size: [cuboid.size.x, cuboid.size.y, cuboid.size.z],
      material: cuboid.material,
      solid: cuboid.solid,
    })),
  });
}
