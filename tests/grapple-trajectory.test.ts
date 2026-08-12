// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  GRAPPLE_TRAJECTORY_DEFAULTS,
  createGrapplePullTrajectory,
  createLockedCableFlight,
  sampleGrapplePull,
  sampleGrappleReleaseVelocity,
  sampleGrappleSweep,
  sampleLockedCableFlight,
  sweepGrappleSegment,
} from "../src/grapple/index.ts";

test("locked cable flight snapshots one target and cannot retarget after fire", () => {
  const mutableStart = { x: 0, y: 1, z: 0 };
  const mutableSocket = { x: 6, y: 1, z: 0 };
  const flight = createLockedCableFlight({
    targetId: "span-far",
    start: mutableStart,
    socket: mutableSocket,
  });
  mutableStart.x = 50;
  mutableSocket.x = 99;

  assert.equal(Object.isFrozen(flight), true);
  assert.deepEqual(flight.start, { x: 0, y: 1, z: 0 });
  assert.deepEqual(flight.socket, { x: 6, y: 1, z: 0 });
  assert.equal(sampleLockedCableFlight(flight, 2).targetId, "span-far");
  assert.deepEqual(sampleLockedCableFlight(flight, 2).position, { x: 2.4, y: 1, z: 0 });
  assert.deepEqual(sampleLockedCableFlight(flight, 5).position, { x: 6, y: 1, z: 0 });
  assert.equal(sampleLockedCableFlight(flight, 5).arrived, true);
});

test("pull curve is byte-deterministic at fixed updates and lands exactly", () => {
  const planA = createGrapplePullTrajectory({
    targetId: "span-far",
    start: { x: -20, y: 6, z: -15 },
    landing: { x: -26, y: 7, z: -19 },
  });
  const planB = createGrapplePullTrajectory(JSON.parse(JSON.stringify({
    targetId: "span-far",
    start: { x: -20, y: 6, z: -15 },
    landing: { x: -26, y: 7, z: -19 },
  })));
  assert.deepEqual(planA, planB);
  assert.ok(planA.durationSeconds >= 0.48 && planA.durationSeconds <= 0.88);
  assert.ok(planA.arcHeight <= 1.75);

  const lastIndex = Math.ceil(planA.durationSeconds / (1 / 60));
  const sequenceA = Array.from({ length: lastIndex + 1 }, (_, index) => sampleGrapplePull(planA, index));
  const sequenceB = Array.from({ length: lastIndex + 1 }, (_, index) => sampleGrapplePull(planB, index));
  assert.equal(JSON.stringify(sequenceA), JSON.stringify(sequenceB));
  assert.deepEqual(sequenceA[0].position, planA.start);
  assert.deepEqual(sequenceA.at(-1).position, planA.landing);
  assert.equal(sequenceA.at(-1).arrived, true);

  for (let index = 1; index < sequenceA.length; index += 1) {
    assert.ok(sequenceA[index].normalizedTime >= sequenceA[index - 1].normalizedTime);
    assert.ok(sequenceA[index].horizontalProgress >= sequenceA[index - 1].horizontalProgress);
  }
});

test("release velocity is the bounded analytic derivative of the pull curve", () => {
  const plan = createGrapplePullTrajectory({
    targetId: "derivative",
    start: { x: 0, y: 0, z: 0 },
    landing: { x: 3, y: 0.25, z: 0 },
  });
  const index = 20;
  const delta = 1 / 60;
  const velocity = sampleGrappleReleaseVelocity(plan, index, delta);
  const before = sampleGrapplePull(plan, index - 1, delta).position;
  const after = sampleGrapplePull(plan, index + 1, delta).position;
  const finiteDifference = {
    x: (after.x - before.x) / (2 * delta),
    y: (after.y - before.y) / (2 * delta),
    z: (after.z - before.z) / (2 * delta),
  };
  assert.ok(Math.abs(velocity.x - finiteDifference.x) < 1e-10);
  assert.ok(Math.abs(velocity.y - finiteDifference.y) < 0.02);
  assert.ok(Math.abs(velocity.z - finiteDifference.z) < 1e-10);
  assert.ok(Math.hypot(velocity.x, velocity.z) <= 8.5 + Number.EPSILON);
  assert.ok(Math.abs(velocity.y) <= 18);
  assert.deepEqual(velocity, sampleGrappleReleaseVelocity(plan, index, delta));

  const longPlan = createGrapplePullTrajectory({
    targetId: "bounded",
    start: { x: 0, y: 0, z: 0 },
    landing: { x: 100, y: 100, z: 0 },
  });
  const bounded = sampleGrappleReleaseVelocity(longPlan, 0);
  assert.ok(Math.abs(Math.hypot(bounded.x, bounded.z) - 8.5) < 1e-12);
  assert.equal(bounded.y, 18);
});

test("sweep samples never exceed 0.20 units and cannot tunnel through blockers", () => {
  const from = { x: 0, y: 0, z: 0 };
  const to = { x: 1.01, y: 0, z: 0 };
  const samples = sampleGrappleSweep(from, to);
  assert.equal(samples.length, 6);
  assert.deepEqual(samples.at(-1), to);
  let previous = from;
  for (const sample of samples) {
    assert.ok(
      Math.hypot(sample.x - previous.x, sample.y - previous.y, sample.z - previous.z)
        <= GRAPPLE_TRAJECTORY_DEFAULTS.maximumSweepStep + Number.EPSILON,
    );
    previous = sample;
  }

  const collision = sweepGrappleSegment(from, to, {
    isBlocked: (position) => position.x >= 0.5,
  });
  assert.equal(collision.clear, false);
  assert.equal(collision.blockedSampleIndex, 2);
  assert.equal(collision.samples.length, 3);
  assert.deepEqual(collision.blockedPosition, collision.samples[2]);
  assert.ok(collision.blockedPosition.x < 0.6, "bounded sampling catches the thin obstacle promptly");

  const clear = sweepGrappleSegment(from, to, { isBlocked: () => false }, 0.1);
  assert.equal(clear.clear, true);
  assert.equal(clear.samples.length, 11);
  assert.equal(clear.blockedSampleIndex, null);
  assert.equal(clear.blockedPosition, null);
});

test("zero-length sweeps and cable flights terminate without phantom samples", () => {
  const point = { x: 4, y: 2, z: -1 };
  assert.deepEqual(sampleGrappleSweep(point, point), []);
  const flight = createLockedCableFlight({ targetId: "same", start: point, socket: point });
  const sample = sampleLockedCableFlight(flight, 0);
  assert.equal(sample.arrived, true);
  assert.equal(sample.progress, 1);
  assert.deepEqual(sample.position, point);
});
