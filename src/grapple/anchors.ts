import { worldToChunk } from "../world/coords.ts";
import { hashString } from "../world/hash.ts";
import type {
  GrappleAnchorDefinition,
  GrappleAnchorRecord,
  GrappleVec3,
} from "./types.ts";

export type GrappleAnchorIndexIssueKind =
  | "duplicate-id"
  | "transform-mismatch"
  | "descriptor-mismatch"
  | "invalid-owner";

export interface GrappleAnchorIndexIssue {
  readonly id: string;
  readonly kind: GrappleAnchorIndexIssueKind;
  readonly recordCount: number;
}

/** Serializable resident snapshot; no Map or live world object crosses the seam. */
export interface GrappleAnchorIndexSnapshot {
  readonly digest: string;
  readonly anchors: readonly GrappleAnchorRecord[];
  readonly issues: readonly GrappleAnchorIndexIssue[];
  readonly duplicateIds: readonly string[];
  readonly transformMismatchIds: readonly string[];
  readonly descriptorMismatchIds: readonly string[];
  readonly invalidOwnerIds: readonly string[];
}

export interface GrappleAnchorResidency {
  readonly socketResident?: boolean;
  readonly landingResident?: boolean;
  readonly socketDigest?: string;
  readonly landingDigest?: string;
}

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${label} must be finite, received ${value}`);
  }
  return Object.is(value, -0) ? 0 : value;
}

function cloneVec3(label: string, value: GrappleVec3): GrappleVec3 {
  return Object.freeze({
    x: finite(`${label}.x`, value.x),
    y: finite(`${label}.y`, value.y),
    z: finite(`${label}.z`, value.z),
  });
}

function normalizedDefinition(definition: GrappleAnchorDefinition): GrappleAnchorDefinition {
  if (definition.id.trim().length === 0) throw new TypeError("Anchor id must not be empty");
  if (definition.routeId.trim().length === 0) throw new TypeError("Anchor routeId must not be empty");
  if (!Number.isInteger(definition.ownerChunk.x) || !Number.isInteger(definition.ownerChunk.z)) {
    throw new TypeError("Anchor ownerChunk coordinates must be integers");
  }
  const maxRange = finite("Anchor maxRange", definition.maxRange);
  if (maxRange <= 0) throw new RangeError("Anchor maxRange must be greater than zero");
  if (typeof definition.enabled !== "boolean") {
    throw new TypeError("Anchor enabled must be a boolean");
  }

  return Object.freeze({
    id: definition.id,
    routeId: definition.routeId,
    socket: cloneVec3("Anchor socket", definition.socket),
    landing: cloneVec3("Anchor landing", definition.landing),
    ownerChunk: Object.freeze({ x: definition.ownerChunk.x, z: definition.ownerChunk.z }),
    maxRange,
    priority: finite("Anchor priority", definition.priority),
    enabled: definition.enabled,
  });
}

function canonicalNumber(value: number): string {
  return JSON.stringify(Object.is(value, -0) ? 0 : value);
}

/** Canonical definition text is deliberately independent of object key order. */
export function canonicalizeGrappleAnchor(definition: GrappleAnchorDefinition): string {
  const anchor = normalizedDefinition(definition);
  return [
    JSON.stringify(anchor.id),
    JSON.stringify(anchor.routeId),
    canonicalNumber(anchor.socket.x),
    canonicalNumber(anchor.socket.y),
    canonicalNumber(anchor.socket.z),
    canonicalNumber(anchor.landing.x),
    canonicalNumber(anchor.landing.y),
    canonicalNumber(anchor.landing.z),
    canonicalNumber(anchor.ownerChunk.x),
    canonicalNumber(anchor.ownerChunk.z),
    canonicalNumber(anchor.maxRange),
    canonicalNumber(anchor.priority),
    anchor.enabled ? "1" : "0",
  ].join("|");
}

export function grappleAnchorDigest(definition: GrappleAnchorDefinition): string {
  return `ga-${hashString(canonicalizeGrappleAnchor(definition)).toString(16).padStart(8, "0")}`;
}

export function createGrappleAnchorRecord(
  definition: GrappleAnchorDefinition,
  residency: GrappleAnchorResidency = {},
): GrappleAnchorRecord {
  const normalized = normalizedDefinition(definition);
  const expectedDigest = grappleAnchorDigest(normalized);
  return Object.freeze({
    definition: normalized,
    expectedDigest,
    socketDigest: residency.socketDigest ?? expectedDigest,
    landingDigest: residency.landingDigest ?? expectedDigest,
    socketResident: residency.socketResident ?? true,
    landingResident: residency.landingResident ?? true,
  });
}

function definitionOwnerIsValid(definition: GrappleAnchorDefinition): boolean {
  const expected = worldToChunk(Math.floor(definition.socket.x), Math.floor(definition.socket.z));
  return expected.x === definition.ownerChunk.x && expected.z === definition.ownerChunk.z;
}

function recordSortKey(record: GrappleAnchorRecord): string {
  return [
    canonicalizeGrappleAnchor(record.definition),
    record.expectedDigest,
    record.socketDigest,
    record.landingDigest,
    record.socketResident ? "1" : "0",
    record.landingResident ? "1" : "0",
  ].join("|");
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function frozenIssue(
  id: string,
  kind: GrappleAnchorIndexIssueKind,
  recordCount: number,
): GrappleAnchorIndexIssue {
  return Object.freeze({ id, kind, recordCount });
}

/**
 * Invalid or ambiguous IDs are quarantined instead of resolving by load order.
 * Exact duplicates therefore cannot silently become a selectable second fact.
 */
export function buildGrappleAnchorIndex(
  records: readonly GrappleAnchorRecord[],
): GrappleAnchorIndexSnapshot {
  const grouped = new Map<string, GrappleAnchorRecord[]>();
  for (const source of records) {
    const normalized = Object.freeze({
      definition: normalizedDefinition(source.definition),
      expectedDigest: source.expectedDigest,
      socketDigest: source.socketDigest,
      landingDigest: source.landingDigest,
      socketResident: source.socketResident,
      landingResident: source.landingResident,
    });
    const list = grouped.get(normalized.definition.id) ?? [];
    list.push(normalized);
    grouped.set(normalized.definition.id, list);
  }

  const anchors: GrappleAnchorRecord[] = [];
  const issues: GrappleAnchorIndexIssue[] = [];
  for (const id of [...grouped.keys()].sort(compareCodeUnits)) {
    const group = grouped.get(id)!.sort((a, b) => compareCodeUnits(recordSortKey(a), recordSortKey(b)));
    const definitions = new Set(group.map((record) => canonicalizeGrappleAnchor(record.definition)));

    if (group.length > 1) {
      issues.push(frozenIssue(
        id,
        definitions.size > 1 ? "transform-mismatch" : "duplicate-id",
        group.length,
      ));
      continue;
    }

    const record = group[0]!;
    if (!definitionOwnerIsValid(record.definition)) {
      issues.push(frozenIssue(id, "invalid-owner", 1));
      continue;
    }
    if (
      record.expectedDigest !== grappleAnchorDigest(record.definition)
      || record.socketDigest !== record.expectedDigest
      || record.landingDigest !== record.expectedDigest
    ) {
      issues.push(frozenIssue(id, "descriptor-mismatch", 1));
      continue;
    }
    anchors.push(record);
  }

  const idsFor = (kind: GrappleAnchorIndexIssueKind): readonly string[] => Object.freeze(
    issues.filter((issue) => issue.kind === kind).map((issue) => issue.id),
  );
  return Object.freeze({
    digest: `gai-${hashString(anchors.map(recordSortKey).join("\n")).toString(16).padStart(8, "0")}`,
    anchors: Object.freeze(anchors),
    issues: Object.freeze(issues),
    duplicateIds: idsFor("duplicate-id"),
    transformMismatchIds: idsFor("transform-mismatch"),
    descriptorMismatchIds: idsFor("descriptor-mismatch"),
    invalidOwnerIds: idsFor("invalid-owner"),
  });
}

export function findGrappleAnchor(
  index: GrappleAnchorIndexSnapshot,
  anchorId: string,
): GrappleAnchorRecord | null {
  return index.anchors.find((record) => record.definition.id === anchorId) ?? null;
}
