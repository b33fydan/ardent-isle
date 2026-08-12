// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { createGrappleAnchorRecord, selectGrappleAnchor } from "../src/grapple/index.ts";

import {
  DEFAULT_WORLD_SEED,
  RETRIEVAL_SPAN,
  containsPointInRecoveryVolume,
  createTraversalWorldAdapter,
  findRetrievalSpanRecoveryVolume,
  sampleTraversalOccupancy,
  worldToChunk,
} from "../src/world/index.ts";

test("Retrieval Span landing and line-of-sight adapters use one coordinate truth", () => {
  const adapter = createTraversalWorldAdapter(DEFAULT_WORLD_SEED);
  const [nearPad, farPad] = RETRIEVAL_SPAN.pads;
  const [farAnchor, returnAnchor] = RETRIEVAL_SPAN.anchors;
  assert.ok(nearPad && farPad && farAnchor && returnAnchor);

  const nearLanding = adapter.validateLanding(nearPad.landing, 0.34, 2);
  const farLanding = adapter.validateLanding(farPad.landing, 0.34, 2);
  assert.equal(nearLanding.valid, true);
  assert.equal(farLanding.valid, true);
  assert.equal(nearLanding.probes.length, 5);
  assert.equal(farLanding.probes.length, 5);
  assert.ok(nearLanding.probes.every((probe) => probe.groundY === 6 && probe.clear));
  assert.ok(farLanding.probes.every((probe) => probe.groundY === 7 && probe.clear));
  assert.equal(adapter.isSolidVoxel(-22, 1, -16), true);
  assert.equal(adapter.isSolidVoxel(-22, 2, -16), false);

  const outbound = adapter.sampleLineOfSight(
    { x: -20, y: 7.25, z: -15 },
    farAnchor.socket,
    0.25,
  );
  const returning = adapter.sampleLineOfSight(
    { x: -26, y: 8.25, z: -19 },
    returnAnchor.socket,
    0.25,
  );
  assert.deepEqual(
    { clear: outbound.clear, intervals: outbound.intervalCount, blocker: outbound.blocker },
    { clear: true, intervals: 38, blocker: null },
  );
  assert.deepEqual(
    { clear: returning.clear, intervals: returning.intervalCount, blocker: returning.blocker },
    { clear: true, intervals: 35, blocker: null },
  );

  const outboundChunks = new Set();
  for (let index = 0; index <= outbound.intervalCount; index += 1) {
    const amount = index / outbound.intervalCount;
    const x = -20 + (farAnchor.socket.x + 20) * amount;
    const z = -15 + (farAnchor.socket.z + 15) * amount;
    outboundChunks.add(`${worldToChunk(Math.floor(x), Math.floor(z)).x}:${worldToChunk(Math.floor(x), Math.floor(z)).z}`);
  }
  assert.ok(outboundChunks.has("-2:-2"));
  assert.ok(outboundChunks.has("-3:-2"));
});

test("the marked Crown stance rejects the aimed far anchor solely as occluded", () => {
  const adapter = createTraversalWorldAdapter(DEFAULT_WORLD_SEED);
  const witness = RETRIEVAL_SPAN.occlusionWitness;
  const anchors = RETRIEVAL_SPAN.anchors.map((anchor) => createGrappleAnchorRecord(anchor));
  const selection = selectGrappleAnchor({
    playerChest: {
      x: witness.stance.x,
      y: witness.stance.y + 1.1,
      z: witness.stance.z,
    },
    aimWorld: witness.aimWorld,
    anchors,
    occupancy: adapter,
  });
  const target = selection.evaluations.find(
    (evaluation) => evaluation.anchorId === witness.targetAnchorId,
  );
  assert.ok(target);
  assert.equal(selection.selected, null);
  assert.deepEqual(target.rejectionReasons, ["occluded"]);
  assert.ok(target.distance > 2.25 && target.distance < 12);
  assert.ok(target.aimDot > 0.999_999);

  const lineOfSight = adapter.sampleLineOfSight(
    {
      x: witness.stance.x,
      y: witness.stance.y + 1.1,
      z: witness.stance.z,
    },
    RETRIEVAL_SPAN.anchors[0].socket,
    0.25,
  );
  assert.deepEqual(
    { clear: lineOfSight.clear, blocker: lineOfSight.blocker, blockerCell: lineOfSight.blockerCell },
    { clear: false, blocker: "landmark", blockerCell: witness.blockerCell },
  );
});

test("non-solid bracket cuboids never enter voxel occupancy", () => {
  const adapter = createTraversalWorldAdapter(DEFAULT_WORLD_SEED);
  for (const anchor of RETRIEVAL_SPAN.anchors) {
    assert.equal(adapter.sampleOccupancy(anchor.socket).solid, false);
    for (const cuboid of anchor.bracketCuboids) {
      const center = {
        x: anchor.socket.x + cuboid.centerOffset.x,
        y: anchor.socket.y + cuboid.centerOffset.y,
        z: anchor.socket.z + cuboid.centerOffset.z,
      };
      const occupancy = sampleTraversalOccupancy(DEFAULT_WORLD_SEED, center);
      assert.equal(occupancy.solid, false, `${anchor.id} bracket metadata is not collision`);
      assert.equal(occupancy.blocker, null);
    }
  }
});

test("two half-open recovery volumes partition the authored cut without overlap", () => {
  const [near, far] = RETRIEVAL_SPAN.recoveryVolumes;
  assert.ok(near && far);
  assert.deepEqual(
    RETRIEVAL_SPAN.recoveryVolumes.map(({ id, ownerChunk, min, max, restore }) => ({
      id, ownerChunk, min, max, restore,
    })),
    [
      {
        id: "retrieval-span:near-rift",
        ownerChunk: { x: -2, z: -2 },
        min: { x: -24, y: 1.5, z: -18 },
        max: { x: -21, y: 5.75, z: -15 },
        restore: { x: -20, y: 6, z: -15 },
      },
      {
        id: "retrieval-span:far-rift",
        ownerChunk: { x: -3, z: -2 },
        min: { x: -27, y: 1.5, z: -19 },
        max: { x: -24, y: 6.75, z: -16 },
        restore: { x: -26, y: 7, z: -19 },
      },
    ],
  );

  for (const cell of RETRIEVAL_SPAN.terrainCells.filter((value) => value.kind === "cut")) {
    const center = { x: cell.x + 0.5, y: 2, z: cell.z + 0.5 };
    const matches = RETRIEVAL_SPAN.recoveryVolumes.filter((volume) =>
      containsPointInRecoveryVolume(volume, center),
    );
    assert.equal(matches.length, 1, `cut cell ${cell.x}:${cell.z} has exactly one recovery owner`);
    assert.equal(findRetrievalSpanRecoveryVolume(center)?.id, matches[0]?.id);
  }

  assert.equal(containsPointInRecoveryVolume(near, near.min), true, "minimum is inclusive");
  assert.equal(
    containsPointInRecoveryVolume(near, { x: near.max.x, y: near.min.y, z: near.min.z }),
    false,
    "maximum is half-open",
  );
  assert.equal(containsPointInRecoveryVolume(far, { x: -24, y: 2, z: -17 }), false);
  assert.equal(containsPointInRecoveryVolume(near, { x: -24, y: 2, z: -17 }), true);
  assert.equal(findRetrievalSpanRecoveryVolume(near.restore), null);
  assert.equal(findRetrievalSpanRecoveryVolume(far.restore), null);
  assert.equal(findRetrievalSpanRecoveryVolume({ x: Number.NaN, y: 2, z: -17 }), null);
});
