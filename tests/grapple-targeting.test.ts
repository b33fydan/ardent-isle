// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  GRAPPLE_FAILURE_REASONS,
  GRAPPLE_TARGET_REJECTION_REASONS,
  buildGrappleAnchorIndex,
  createGrappleAnchorRecord,
  findGrappleAnchor,
  grappleAnchorDigest,
  selectGrappleAnchor,
  testGrappleLandingClearance,
  testGrappleLineOfSight,
} from "../src/grapple/index.ts";
import { worldToChunk } from "../src/world/coords.ts";

const PLAYER_CHEST = Object.freeze({ x: 0.5, y: 1.5, z: 0.5 });
const AIM_EAST = Object.freeze({ x: 1, z: 0 });
const EMPTY_OCCUPANCY = Object.freeze({ isSolidVoxel: (_x, y, _z) => y < 0 });

function anchorDefinition(
  id: string,
  overrides: Record<string, unknown> = {},
) {
  const socket = overrides.socket ?? { x: 6.5, y: 1.5, z: 0.5 };
  const landing = overrides.landing ?? { x: 6.5, y: 0, z: 0.5 };
  return {
    id,
    routeId: "retrieval-span",
    socket,
    landing,
    ownerChunk: overrides.ownerChunk ?? worldToChunk(Math.floor(socket.x), Math.floor(socket.z)),
    maxRange: overrides.maxRange ?? 12,
    priority: overrides.priority ?? 0,
    enabled: overrides.enabled ?? true,
  };
}

function record(id: string, overrides: Record<string, unknown> = {}) {
  return createGrappleAnchorRecord(anchorDefinition(id, overrides), overrides.residency ?? {});
}

function select(anchors, occupancy = EMPTY_OCCUPANCY, overrides = {}) {
  return selectGrappleAnchor({
    playerChest: PLAYER_CHEST,
    aimWorld: AIM_EAST,
    anchors,
    occupancy,
    ...overrides,
  });
}

test("anchor index and target result are identical across load order and reload", () => {
  const records = [
    record("span-west", { socket: { x: 6.5, y: 1.5, z: 1.5 }, priority: 2 }),
    record("span-center", { socket: { x: 6.5, y: 1.5, z: 0.5 }, priority: 4 }),
    record("span-near", { socket: { x: 5.5, y: 1.5, z: 1 }, priority: 1 }),
  ];
  const forward = buildGrappleAnchorIndex(records);
  const reverse = buildGrappleAnchorIndex([...records].reverse());
  const reload = buildGrappleAnchorIndex(JSON.parse(JSON.stringify(records)));

  assert.equal(forward.digest, reverse.digest);
  assert.equal(forward.digest, reload.digest);
  assert.deepEqual(forward, reverse);
  assert.deepEqual(forward, reload);
  assert.equal(findGrappleAnchor(forward, "span-center")?.definition.id, "span-center");
  assert.equal(findGrappleAnchor(forward, "missing"), null);

  const selections = [forward, reverse, reload].map((index) => select(index.anchors));
  assert.deepEqual(selections[0], selections[1]);
  assert.deepEqual(selections[0], selections[2]);
  assert.equal(selections[0].selected?.anchorId, "span-center");
  assert.deepEqual(
    selections[0].evaluations.map((evaluation) => evaluation.anchorId),
    ["span-center", "span-near", "span-west"],
    "receipt candidates remain in stable ID order rather than score/load order",
  );

  const ambiguousA = record("ambiguous", {
    socket: { x: 6.5, y: 1.5, z: 0.5 },
    landing: { x: 6.5, y: 0, z: 0.5 },
  });
  const ambiguousB = record("ambiguous", {
    socket: { x: 6.5, y: 1.5, z: 1.5 },
    landing: { x: 6.5, y: 0, z: 1.5 },
  });
  assert.deepEqual(
    select([ambiguousA, ambiguousB]),
    select([ambiguousB, ambiguousA]),
    "even unindexed ambiguous input cannot reintroduce load-order behavior",
  );
});

test("score tuple resolves aim, distance, priority, then stable ID", () => {
  const aimWinner = record("z-aim", { socket: { x: 6.5, y: 1.5, z: 0.5 }, priority: 99 });
  const nearButAngled = record("a-near", { socket: { x: 5.5, y: 1.5, z: 1 }, priority: -99 });
  assert.equal(select([nearButAngled, aimWinner]).selected?.anchorId, "z-aim");

  const near = record("z-near", { socket: { x: 5.5, y: 1.5, z: 0.5 }, priority: 99 });
  const far = record("a-far", { socket: { x: 6.5, y: 1.5, z: 0.5 }, priority: -99 });
  assert.equal(select([far, near]).selected?.anchorId, "z-near");

  const priority = record("z-priority", { priority: -2 });
  const noPriority = record("a-no-priority", { priority: 2 });
  assert.equal(select([noPriority, priority]).selected?.anchorId, "z-priority");

  const alpha = record("alpha");
  const zeta = record("zeta");
  const tied = select([zeta, alpha]);
  assert.equal(tied.selected?.anchorId, "alpha");
  assert.deepEqual(tied.selected?.score.slice(0, 3), [-10_000, 3_600, 0]);
});

test("range, cone, vertical, residency, disabled, LOS, and landing failures are explicit", () => {
  const cases = [
    [record("too-near", { socket: { x: 2.5, y: 1.5, z: 0.5 } }), "out-of-range"],
    [record("too-far", { socket: { x: 13, y: 1.5, z: 0.5 } }), "out-of-range"],
    [record("behind", { socket: { x: -5.5, y: 1.5, z: 0.5 } }), "outside-cone"],
    [record("too-high", { socket: { x: 6.5, y: 9.51, z: 0.5 } }), "vertical-out-of-range"],
    [record("too-low", { socket: { x: 6.5, y: -1.51, z: 0.5 } }), "vertical-out-of-range"],
    [record("disabled", { enabled: false }), "disabled"],
    [record("unavailable", { residency: { landingResident: false } }), "target-unavailable"],
  ];
  for (const [candidate, expectedReason] of cases) {
    const result = select([candidate]);
    assert.equal(result.selected, null, candidate.definition.id);
    assert.ok(result.evaluations[0].rejectionReasons.includes(expectedReason), candidate.definition.id);
  }

  const source = record("digest-corrupt");
  const digestCorrupt = { ...source, expectedDigest: "wrong-digest" };
  assert.ok(
    select([digestCorrupt]).evaluations[0].rejectionReasons.includes("target-unavailable"),
  );

  const blockedLine = Object.freeze({
    isSolidVoxel: (x, y, z) => x === 3 && y === 1 && z === 0,
  });
  const occluded = select([record("occluded")], blockedLine);
  assert.equal(occluded.selected, null);
  assert.ok(occluded.evaluations[0].rejectionReasons.includes("occluded"));

  const radiusBlocked = Object.freeze({
    isSolidVoxel: (x, y, z) => x === 5 && y === 0 && z === 0,
  });
  const invalidLanding = select([
    record("radius-blocked", { landing: { x: 6.1, y: 0, z: 0.5 } }),
  ], radiusBlocked);
  assert.equal(invalidLanding.selected, null);
  assert.ok(invalidLanding.evaluations[0].rejectionReasons.includes("invalid-landing"));
});

test("voxel LOS ignores the launch cell but checks solid truth through the socket cell", () => {
  const start = { x: 0.5, y: 1.5, z: 0.5 };
  const end = { x: 4.5, y: 1.5, z: 0.5 };
  const launchOnly = {
    isSolidVoxel: (x, y, z) => x === 0 && y === 1 && z === 0,
  };
  assert.equal(testGrappleLineOfSight(start, end, launchOnly).clear, true);

  const socketCellSolid = {
    isSolidVoxel: (x, y, z) => x === 4 && y === 1 && z === 0,
  };
  assert.equal(testGrappleLineOfSight(start, end, socketCellSolid).clear, false);

  const intervening = {
    isSolidVoxel: (x, y, z) => x === 2 && y === 1 && z === 0,
  };
  const blocked = testGrappleLineOfSight(start, end, intervening, 0.25);
  assert.equal(blocked.clear, false);
  assert.deepEqual(blocked.blockedVoxel, { x: 2, y: 1, z: 0 });
  assert.ok(blocked.sampleCount > 0);
});

test("landing clearance checks body clearance and solid even support at center plus radius probes", () => {
  const seen = new Set();
  const landing = testGrappleLandingClearance(
    { x: 6.1, y: 0, z: 4.1 },
    { isSolidVoxel: (x, y, z) => (seen.add(`${x}:${y}:${z}`), y === -1) },
    0.34,
    1.8,
  );
  assert.equal(landing.clear, true);
  assert.equal(landing.reason, "none");
  assert.equal(landing.sampleCount, 15);
  assert.ok(seen.has("6:0:4"), "center probe");
  assert.ok(seen.has("5:0:4"), "negative-X radius probe");
  assert.ok(seen.has("6:0:3"), "negative-Z radius probe");
  assert.ok(seen.has("6:1:4"), "upper clearance probe");
  assert.ok(seen.has("6:-1:4"), "support below center");
  assert.ok(seen.has("5:-1:4"), "support below radius");
});

test("landing clearance rejects midair and uneven edge support independently of body clearance", () => {
  const midair = testGrappleLandingClearance(
    { x: 6.1, y: 4, z: 4.1 },
    { isSolidVoxel: () => false },
  );
  assert.equal(midair.clear, false);
  assert.equal(midair.reason, "unsupported");
  assert.deepEqual(midair.unsupportedVoxel, { x: 6, y: 3, z: 4 });

  const uneven = testGrappleLandingClearance(
    { x: 6.1, y: 4, z: 4.1 },
    { isSolidVoxel: (x, y, z) => y === 3 && x === 6 && z === 4 },
  );
  assert.equal(uneven.clear, false);
  assert.equal(uneven.reason, "uneven-support");
  assert.deepEqual(uneven.unsupportedVoxel, { x: 5, y: 3, z: 4 });
});

test("anchor index quarantines duplicate, mismatched, corrupt, and wrongly owned facts", () => {
  const duplicate = record("duplicate");
  const mismatchA = record("mismatch");
  const mismatchB = record("mismatch", { socket: { x: 7.5, y: 1.5, z: 0.5 } });
  const corruptSource = record("corrupt");
  const corrupt = { ...corruptSource, landingDigest: "wrong-digest" };
  const wrongOwner = record("wrong-owner", { ownerChunk: { x: 99, z: 99 } });
  const valid = record("valid");

  const index = buildGrappleAnchorIndex([
    valid,
    duplicate,
    mismatchA,
    corrupt,
    duplicate,
    wrongOwner,
    mismatchB,
  ]);
  assert.deepEqual(index.anchors.map((candidate) => candidate.definition.id), ["valid"]);
  assert.deepEqual(index.duplicateIds, ["duplicate"]);
  assert.deepEqual(index.transformMismatchIds, ["mismatch"]);
  assert.deepEqual(index.descriptorMismatchIds, ["corrupt"]);
  assert.deepEqual(index.invalidOwnerIds, ["wrong-owner"]);
  assert.equal(grappleAnchorDigest(valid.definition), valid.expectedDigest);

  const reversed = buildGrappleAnchorIndex([
    mismatchB,
    wrongOwner,
    duplicate,
    corrupt,
    mismatchA,
    duplicate,
    valid,
  ]);
  assert.deepEqual(reversed, index);
});

test("failure and rejection vocabularies are closed, stable, and duplicate-free", () => {
  assert.deepEqual(GRAPPLE_FAILURE_REASONS, [
    "none",
    "no-aim",
    "no-candidate",
    "out-of-range",
    "outside-cone",
    "occluded",
    "invalid-landing",
    "target-unavailable",
    "released-before-latch",
    "released-grounded",
    "released-airborne",
    "path-blocked",
    "recovery-volume",
    "fall-timeout",
    "input-disabled",
    "input-disconnected",
  ]);
  assert.equal(new Set(GRAPPLE_FAILURE_REASONS).size, GRAPPLE_FAILURE_REASONS.length);
  assert.equal(new Set(GRAPPLE_TARGET_REJECTION_REASONS).size, GRAPPLE_TARGET_REJECTION_REASONS.length);

  const noAim = select([record("candidate")], EMPTY_OCCUPANCY, { aimWorld: { x: 0.1, z: 0 } });
  assert.equal(noAim.failureReason, "no-aim");
  assert.equal(noAim.selected, null);
  assert.ok(noAim.evaluations[0].rejectionReasons.includes("no-aim"));
});
