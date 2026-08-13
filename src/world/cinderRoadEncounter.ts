import type {
  GroundedEncounterCanonicalDefinition,
  GroundedEncounterDefinition,
} from "../combat/types.ts";
import { chunkKey } from "./coords.ts";
import { hashString } from "./hash.ts";
import type { ChunkCoord, WorldPoint3 } from "./types.ts";

function point(x: number, y: number, z: number): WorldPoint3 {
  return Object.freeze({ x, y, z });
}

function planar(x: number, z: number): Readonly<{ x: number; z: number }> {
  return Object.freeze({ x, z });
}

function floorCell(x: number, z: number): Readonly<{ x: number; z: number }> {
  return Object.freeze({ x, z });
}

/** Exact canonical JSON from the approved Slice 2B contract. */
export const CINDER_ROAD_ENCOUNTER_CANONICAL: GroundedEncounterCanonicalDefinition = Object.freeze({
  id: "cinder-court",
  title: "The Unanswered Court",
  ownerChunk: Object.freeze({ x: -3, z: -3 }),
  entryVolume: Object.freeze({
    min: point(-32.5, 7.5, -25.85),
    max: point(-30.5, 10.5, -25.35),
  }),
  floorY: 8,
  bodyCenterBounds: Object.freeze({
    min: planar(-32.66, -28.66),
    max: planar(-29.34, -25.34),
  }),
  floorCells: Object.freeze([
    floorCell(-33, -29),
    floorCell(-32, -29),
    floorCell(-31, -29),
    floorCell(-30, -29),
    floorCell(-33, -28),
    floorCell(-32, -28),
    floorCell(-31, -28),
    floorCell(-30, -28),
    floorCell(-33, -27),
    floorCell(-32, -27),
    floorCell(-31, -27),
    floorCell(-30, -27),
    floorCell(-33, -26),
    floorCell(-32, -26),
    floorCell(-31, -26),
    floorCell(-30, -26),
  ]),
  reset: point(-31.5, 8, -25.5),
  enemy: Object.freeze({
    id: "cinder-court:watcher",
    spawn: point(-31.5, 8, -28.5),
    facing: planar(0, 1),
    aggro: Object.freeze({ enter: 5.25, retain: 6.25 }),
    attack: Object.freeze({ acquire: 1.55, hit: 1.25, cancelBeyond: 1.85 }),
    grappleSocketHeight: 1.35,
  }),
});

/** Digest of the canonical facts above; the public derived field is excluded. */
export const CINDER_ROAD_ENCOUNTER_DIGEST = `cinder-court-v1:${hashString(
  JSON.stringify(CINDER_ROAD_ENCOUNTER_CANONICAL),
).toString(16).padStart(8, "0")}`;

export const CINDER_ROAD_ENCOUNTER: GroundedEncounterDefinition = Object.freeze({
  ...CINDER_ROAD_ENCOUNTER_CANONICAL,
  digest: CINDER_ROAD_ENCOUNTER_DIGEST,
});

export const CINDER_COURT_APPROACH = Object.freeze([
  point(-26, 7, -19),
  point(-26.5, 8, -20.5),
  point(-27.5, 8, -21.5),
  point(-28.5, 8, -22.5),
  point(-29.5, 8, -23.5),
  point(-30.5, 8, -24.5),
  point(-31.5, 8, -25.5),
]);

export function getEncounterDefinitionsForChunk(
  coord: ChunkCoord,
): readonly GroundedEncounterDefinition[] {
  return chunkKey(coord) === chunkKey(CINDER_ROAD_ENCOUNTER.ownerChunk)
    ? Object.freeze([CINDER_ROAD_ENCOUNTER])
    : Object.freeze([]);
}

export function containsPointInEncounterEntryVolume(
  value: WorldPoint3,
  definition: GroundedEncounterDefinition = CINDER_ROAD_ENCOUNTER,
): boolean {
  return containsPointInHalfOpenVolume(value, definition.entryVolume);
}

export function containsPointInEncounterBodyBounds(
  value: Readonly<{ x: number; z: number }>,
  definition: GroundedEncounterDefinition = CINDER_ROAD_ENCOUNTER,
): boolean {
  return (
    Number.isFinite(value.x)
    && Number.isFinite(value.z)
    && value.x >= definition.bodyCenterBounds.min.x
    && value.x < definition.bodyCenterBounds.max.x
    && value.z >= definition.bodyCenterBounds.min.z
    && value.z < definition.bodyCenterBounds.max.z
  );
}

function containsPointInHalfOpenVolume(
  value: WorldPoint3,
  volume: GroundedEncounterDefinition["entryVolume"],
): boolean {
  return (
    Number.isFinite(value.x)
    && Number.isFinite(value.y)
    && Number.isFinite(value.z)
    && value.x >= volume.min.x
    && value.x < volume.max.x
    && value.y >= volume.min.y
    && value.y < volume.max.y
    && value.z >= volume.min.z
    && value.z < volume.max.z
  );
}
