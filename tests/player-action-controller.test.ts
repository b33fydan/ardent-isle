// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { createGrappleAnchorRecord, sampleGrappleReleaseVelocity, selectGrappleAnchor } from '../src/grapple/index.ts';
import { ProductionPlayerMotor } from '../src/player/DebugPlayerMotor.ts';
import { PlayerActionController, SafeGroundTracker, resolveGrappleAttemptFailure } from '../src/player/action/index.ts';

const DT = 1 / 60;
const IDLE_MOVE = Object.freeze({ screenX: 0, screenY: 0, active: false });
const EMPTY_OCCUPANCY = Object.freeze({ isSolidVoxel: (_x, y, _z) => y < 0 });

function attemptAnchor(id, socket, landing = { x: socket.x, y: 0, z: socket.z }) {
  return createGrappleAnchorRecord({
    id,
    routeId: 'attempt-failure-test',
    socket,
    landing,
    ownerChunk: { x: 0, z: 0 },
    maxRange: 12,
    priority: 0,
    enabled: true,
  });
}

function attemptSelection(anchors, occupancy = EMPTY_OCCUPANCY, aimWorld = { x: 1, z: 0 }) {
  return selectGrappleAnchor({
    playerChest: { x: 0, y: 1.1, z: 0 },
    aimWorld,
    anchors,
    occupancy,
  });
}

function input({ held = false, pressed = false, released = false, forcedRelease = 'none' } = {}) {
  return Object.freeze({
    move: IDLE_MOVE,
    grappleAimWorld: Object.freeze({ x: 1, z: 0, active: true }),
    grapple: Object.freeze({ held, pressed, released, forcedRelease }),
    source: 'keyboard',
    gamepadConnected: false,
  });
}

function fixture() {
  let supported = true;
  let recovery = false;
  let blockers = () => false;
  let anchorsEnabled = true;
  let anchorQueryCount = 0;
  let supportQueryCount = 0;
  const targetQueryMilliseconds = [];
  const terrain = {
    getHeight: () => 0,
    // The production terrain contract returns the complete resolved feet
    // position, including its footprint-aware ground height.
    resolveHorizontalMove: (_from, desired) => ({ x: desired.x, y: 0, z: desired.z }),
  };
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawn(0, 0);
  const anchor = createGrappleAnchorRecord({
    id: 'test-anchor', routeId: 'test', socket: { x: 4, y: 1.1, z: 0 },
    landing: { x: 4, y: 0, z: 0 }, ownerChunk: { x: 0, z: 0 },
    maxRange: 12, priority: 0, enabled: true,
  });
  const environment = {
    getGrappleAnchors: () => {
      anchorQueryCount += 1;
      return anchorsEnabled ? [anchor] : [];
    },
    isSolidVoxel: (x, y, z) => (
      (y === -1 && x >= 3 && x <= 4 && z >= -1 && z <= 0)
      || blockers(x, y, z)
    ),
    sampleSupport: () => {
      supportQueryCount += 1;
      return { supported, groundY: 0, clear: true, inRecovery: recovery };
    },
    findRecoveryVolume: () => recovery ? { restore: { x: 0, y: 0, z: 0 } } : null,
    recordTargetQueryMilliseconds: (milliseconds) => targetQueryMilliseconds.push(milliseconds),
  };
  const controller = new PlayerActionController(motor, environment, { x: 0, y: 0, z: 0 });
  return {
    controller,
    motor,
    anchor,
    setSupported: (value) => { supported = value; },
    setRecovery: (value) => { recovery = value; },
    setBlockers: (value) => { blockers = value; },
    setAnchorsEnabled: (value) => { anchorsEnabled = value; },
    getAnchorQueryCount: () => anchorQueryCount,
    getSupportQueryCount: () => supportQueryCount,
    targetQueryMilliseconds,
  };
}

test('target-query instrumentation fires once per real refresh with finite nonnegative time', () => {
  const run = fixture();
  run.controller.update(input(), DT);
  assert.equal(run.getAnchorQueryCount(), 1);
  assert.equal(run.getSupportQueryCount(), 1, 'Grounded reuses one post-move support sample');
  assert.equal(run.targetQueryMilliseconds.length, run.getAnchorQueryCount());
  assert.ok(run.targetQueryMilliseconds.length > 0);
  assert.ok(run.targetQueryMilliseconds.every((value) => Number.isFinite(value) && value >= 0));
});

test('selection refreshes once post-move in Grounded/Seeking and never after target lock', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  assert.equal(run.targetQueryMilliseconds.length, 1);
  assert.equal(run.getSupportQueryCount(), 1);

  run.controller.update(input({ held: true }), DT);
  assert.equal(run.targetQueryMilliseconds.length, 2);
  run.controller.update(input({ held: true }), DT);
  assert.equal(run.targetQueryMilliseconds.length, 3);
  run.controller.update(input({ held: true }), DT);
  assert.equal(run.targetQueryMilliseconds.length, 4);
  assert.equal(run.controller.state, 'Firing');

  run.controller.update(input({ held: true }), DT);
  assert.equal(run.targetQueryMilliseconds.length, 4, 'Firing revalidates locked truth without dynamic selection');
});

test('attempt failure uses the best intent-relevant candidate independent of anchor order', () => {
  const bestOccluded = attemptAnchor('best-occluded', { x: 4, y: 1.1, z: 0 });
  const lowerInvalid = attemptAnchor(
    'lower-invalid',
    { x: 4, y: 1.1, z: 1.5 },
    { x: 4.1, y: 0, z: 1.5 },
  );
  const bestOccludedWorld = {
    isSolidVoxel: (x, y, z) => (
      (x === 2 && y === 1 && z === 0)
      || (x === 4 && y === 0 && z === 1)
    ),
  };
  const forward = attemptSelection([bestOccluded, lowerInvalid], bestOccludedWorld);
  const reverse = attemptSelection([lowerInvalid, bestOccluded], bestOccludedWorld);
  assert.equal(resolveGrappleAttemptFailure(forward), 'occluded');
  assert.equal(resolveGrappleAttemptFailure(reverse), 'occluded');

  const bestInvalid = attemptAnchor(
    'best-invalid',
    { x: 4, y: 1.1, z: 0 },
    { x: 4.1, y: 0, z: 0.1 },
  );
  const lowerOccluded = attemptAnchor('lower-occluded', { x: 4, y: 1.1, z: 1.5 });
  const bestInvalidWorld = {
    isSolidVoxel: (x, y, z) => (
      (x === 4 && y === 0 && z === 0)
      || (x === 3 && y === 1 && z === 1)
    ),
  };
  const scoreFirst = attemptSelection([lowerOccluded, bestInvalid], bestInvalidWorld);
  assert.equal(resolveGrappleAttemptFailure(scoreFirst), 'invalid-landing');
  assert.ok(
    scoreFirst.evaluations.find((evaluation) => evaluation.anchorId === 'lower-occluded')
      .rejectionReasons.includes('occluded'),
    'a lower-scored occlusion cannot override the best relevant candidate',
  );
});

test('attempt failure prioritizes occlusion within one relevant candidate', () => {
  const anchor = attemptAnchor('blocked-and-invalid', { x: 4, y: 1.1, z: 0 });
  const selection = attemptSelection([anchor], {
    isSolidVoxel: (x, y, z) => (
      (x === 2 && y === 1 && z === 0)
      || (x === 4 && y === 0 && z === 0)
    ),
  });
  assert.deepEqual(selection.evaluations[0].rejectionReasons, ['occluded', 'invalid-landing']);
  assert.equal(resolveGrappleAttemptFailure(selection), 'occluded');
});

test('attempt failure preserves no-aim, spawn/no-range, and valid-selection semantics', () => {
  assert.equal(resolveGrappleAttemptFailure(attemptSelection([])), 'no-candidate');

  const distant = attemptAnchor('distant', { x: 13, y: 1.1, z: 0 });
  const distantSelection = attemptSelection([distant], {
    isSolidVoxel: (x, y, z) => x === 2 && y === 1 && z === 0,
  });
  assert.ok(distantSelection.evaluations[0].rejectionReasons.includes('out-of-range'));
  assert.ok(distantSelection.evaluations[0].rejectionReasons.includes('occluded'));
  assert.equal(resolveGrappleAttemptFailure(distantSelection), 'no-candidate');

  const candidate = attemptAnchor('candidate', { x: 4, y: 1.1, z: 0 });
  assert.equal(
    resolveGrappleAttemptFailure(attemptSelection([candidate], EMPTY_OCCUPANCY, { x: 0.1, z: 0 })),
    'no-aim',
  );
  assert.equal(resolveGrappleAttemptFailure(attemptSelection([candidate])), 'none');
});

function advanceTo(controller, wanted, held = true, limit = 180) {
  for (let step = 0; step < limit; step += 1) {
    const snapshot = controller.update(input({ held }), DT);
    if (snapshot.state === wanted) return snapshot;
  }
  assert.fail(`did not reach ${wanted}`);
}

test('closed action flow reaches Seeking, Firing, Pulling, Landing, then Grounded', () => {
  const { controller } = fixture();
  assert.equal(controller.state, 'Grounded');
  assert.equal(controller.update(input({ held: true, pressed: true }), DT).state, 'Seeking');
  assert.equal(advanceTo(controller, 'Firing').lockedTargetId, 'test-anchor');
  advanceTo(controller, 'Pulling');
  const landing = advanceTo(controller, 'Landing');
  assert.equal(landing.selection.selected, null);
  assert.deepEqual(landing.selection.evaluations, []);
  const landed = advanceTo(controller, 'Grounded');
  assert.deepEqual(landed.position, { x: 4, y: 0, z: 0 });
  assert.equal(landed.selection.selected, null);
});

test('pull release resolves to grounded or falling from support truth', () => {
  const safe = fixture();
  safe.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(safe.controller, 'Pulling');
  const grounded = safe.controller.update(input({ released: true }), DT);
  assert.equal(grounded.state, 'Grounded');
  assert.equal(grounded.failureReason, 'released-grounded');
  assert.equal(grounded.velocity.y, 0, 'ground release clears the grapple arc derivative');

  const air = fixture();
  air.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(air.controller, 'Pulling');
  air.setSupported(false);
  const falling = air.controller.update(input({ released: true }), DT);
  assert.equal(falling.state, 'Falling');
  assert.equal(falling.failureReason, 'released-airborne');
  assert.equal(falling.lockedTargetId, null);
  assert.equal(falling.lockedSocket, null);
  assert.equal(falling.lockedLanding, null);
  assert.equal(falling.selection.selected, null);
  assert.deepEqual(falling.selection.evaluations, []);
});

test('recovery volume restores the last safe point after 27 fixed updates', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Pulling');
  run.setSupported(false);
  run.controller.update(input({ released: true }), DT);
  run.setRecovery(true);
  assert.equal(run.controller.update(input(), DT).state, 'Recovering');
  run.setRecovery(false);
  const restored = advanceTo(run.controller, 'Grounded', false, 28);
  assert.deepEqual(restored.position, { x: 0, y: 0, z: 0 });
  assert.deepEqual(restored.velocity, { x: 0, y: 0, z: 0 });
});

test('safe ground commits only after twelve contiguous clear supported updates', () => {
  const tracker = new SafeGroundTracker({ x: 0, y: 0, z: 0 });
  const valid = { supported: true, groundY: 2, clear: true, inRecovery: false };
  for (let update = 0; update < 11; update += 1) tracker.update({ x: 3, y: 2, z: 4 }, valid);
  assert.deepEqual(tracker.point, { x: 0, y: 0, z: 0 });
  tracker.update({ x: 3, y: 2, z: 4 }, valid);
  assert.deepEqual(tracker.point, { x: 3, y: 2, z: 4 });
  tracker.update({ x: 9, y: 2, z: 9 }, { ...valid, inRecovery: true });
  assert.equal(tracker.contiguousUpdates, 0);
});

test('Grounded requires a fresh pressed edge and does not re-seek on lingering hold', () => {
  const run = fixture();
  assert.equal(run.controller.update(input({ held: true }), DT).state, 'Grounded');
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Landing');
  const completed = advanceTo(run.controller, 'Grounded');
  assert.equal(completed.state, 'Grounded');
  for (let update = 0; update < 4; update += 1) {
    assert.equal(run.controller.update(input({ held: true }), DT).state, 'Grounded');
  }
});

test('locked target invalidation cancels the same ID without retargeting', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Firing');
  run.setAnchorsEnabled(false);
  const cancelled = run.controller.update(input({ held: true }), DT);
  assert.equal(cancelled.state, 'Grounded');
  assert.equal(cancelled.failureReason, 'target-unavailable');
  assert.equal(cancelled.lockedTargetId, null);
  assert.equal(cancelled.selection.selected, null);
  assert.deepEqual(cancelled.selection.evaluations, []);
});

test('pull collision sweep includes player radius and body height', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Pulling');
  // The center curve is below x=1, but the positive radius probe enters cell 1.
  run.setBlockers((x, y, z) => x === 1 && y === 1 && z === 0);
  let blocked = null;
  for (let update = 0; update < 30; update += 1) {
    blocked = run.controller.update(input({ held: true }), DT);
    if (blocked.failureReason === 'path-blocked') break;
  }
  assert.equal(blocked.failureReason, 'path-blocked');
  assert.equal(blocked.state, 'Falling');
  assert.equal(blocked.selection.selected, null);
});

test('pull release derivative uses the last applied sample index', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Pulling');
  run.controller.update(input({ held: true }), DT); // applies pull sample index 0
  run.setSupported(false);
  const released = run.controller.update(input({ released: true }), DT);
  const plan = {
    targetId: 'test-anchor',
    start: { x: 0, y: 0, z: 0 },
    landing: { x: 4, y: 0, z: 0 },
    distance: 4,
    durationSeconds: 0.52,
    arcHeight: 0.83,
  };
  assert.deepEqual(released.velocity, sampleGrappleReleaseVelocity(plan, 0, DT));
});

test('a later ledge fall cannot inherit stale vertical velocity from a supported pull release', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Pulling');
  run.controller.update(input({ held: true }), DT);
  const grounded = run.controller.update(input({ released: true }), DT);
  assert.equal(grounded.state, 'Grounded');
  assert.equal(grounded.velocity.y, 0);

  run.setSupported(false);
  assert.equal(run.controller.update(input(), DT).state, 'Falling');
  const firstFall = run.controller.update(input(), DT);
  assert.equal(firstFall.state, 'Falling');
  assert.equal(firstFall.velocity.y, -28 * DT);
});

test('fall sweep clamps to a crossed floor instead of tunneling below it', () => {
  const run = fixture();
  run.motor.spawnAt({ x: 0, y: 0.05, z: 0 });
  run.motor.velocity.set(0, -18, 0);
  run.setSupported(false);
  run.controller.update(input(), DT); // Grounded -> Falling
  run.setSupported(true);
  const landed = run.controller.update(input(), DT);
  assert.equal(landed.state, 'Grounded');
  assert.equal(landed.position.y, 0);
  assert.equal(landed.velocity.y, 0);
});

test('a clear but unsupported mixed-height footprint cannot chatter Falling into Grounded', () => {
  const run = fixture();
  run.motor.spawnAt({ x: -22.513, y: 7, z: -16.71 });
  run.motor.velocity.set(0, -2, 0);
  run.setSupported(false);

  assert.equal(run.controller.update(input(), DT).state, 'Falling');
  for (let update = 0; update < 71; update += 1) {
    assert.equal(run.controller.update(input(), DT).state, 'Falling');
  }
  const recovering = run.controller.update(input(), DT);
  assert.equal(recovering.state, 'Recovering');
  assert.equal(recovering.failureReason, 'fall-timeout');
  assert.equal(recovering.recoveryTrigger, 'fall-timeout');
});

test('falling sweeps the player volume at bounded steps and recovers before a solid body voxel', () => {
  const run = fixture();
  run.motor.spawnAt({ x: 0, y: 2.2, z: 0 });
  run.motor.velocity.set(8.5, 0, 0);
  run.setSupported(false);
  run.setBlockers((x, y, z) => x === 1 && (y === 1 || y === 2) && z === 0);

  assert.equal(run.controller.update(input(), DT).state, 'Falling');
  let recovered = null;
  for (let update = 0; update < 20; update += 1) {
    recovered = run.controller.update(input(), DT);
    if (recovered.state === 'Recovering') break;
  }
  assert.equal(recovered.state, 'Recovering');
  assert.equal(recovered.failureReason, 'path-blocked');
  assert.equal(recovered.recoveryTrigger, 'path-blocked');
  assert.ok(recovered.position.x < 0.66, 'radius stays outside the x=1 blocker cell');
  assert.ok(recovered.playerSweepSamples > 0);
  assert.deepEqual(recovered.velocity, { x: 0, y: 0, z: 0 });
});

test('an invalid held attempt closes with its target-query reason and resets attempt counters', () => {
  const run = fixture();
  run.setAnchorsEnabled(false);
  assert.equal(run.controller.update(input({ held: true, pressed: true }), DT).state, 'Seeking');
  const released = run.controller.update(input({ released: true }), DT);
  assert.equal(released.state, 'Grounded');
  assert.equal(released.failureReason, 'no-candidate');
  assert.equal(released.cableSweepSamples, 0);
  assert.equal(released.playerSweepSamples, 0);
});

test('an in-range aimed LOS-blocked attempt closes as occluded without changing selection summary', () => {
  const run = fixture();
  run.setBlockers((x, y, z) => x === 2 && y === 1 && z === 0);
  const seeking = run.controller.update(input({ held: true, pressed: true }), DT);
  assert.equal(seeking.state, 'Seeking');
  assert.equal(seeking.selection.failureReason, 'no-candidate');
  assert.deepEqual(seeking.selection.evaluations[0].rejectionReasons, ['occluded']);

  const released = run.controller.update(input({ released: true }), DT);
  assert.equal(released.state, 'Grounded');
  assert.equal(released.failureReason, 'occluded');
  assert.equal(released.cableSweepSamples, 0);
  assert.equal(released.playerSweepSamples, 0);
});

test('a valid pre-latch release keeps released-before-latch semantics', () => {
  const run = fixture();
  const seeking = run.controller.update(input({ held: true, pressed: true }), DT);
  assert.equal(seeking.state, 'Seeking');
  assert.equal(seeking.selection.selected?.anchorId, 'test-anchor');

  const released = run.controller.update(input({ released: true }), DT);
  assert.equal(released.state, 'Grounded');
  assert.equal(released.failureReason, 'released-before-latch');
});

test('recovery trigger does not overwrite the initiating airborne-release failure', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Pulling');
  run.setSupported(false);
  run.controller.update(input({ released: true }), DT);
  run.setRecovery(true);
  const recovering = run.controller.update(input(), DT);
  assert.equal(recovering.state, 'Recovering');
  assert.equal(recovering.failureReason, 'released-airborne');
  assert.equal(recovering.recoveryTrigger, 'recovery-volume');
  assert.equal(recovering.lockedTargetId, null);
  assert.equal(recovering.selection.selected, null);
});

test('reset replaces safe point and clears pre-reset contiguity and grapple state', () => {
  const run = fixture();
  for (let update = 0; update < 11; update += 1) run.controller.update(input(), DT);
  run.controller.update(input({ held: true, pressed: true }), DT);
  run.controller.reset({ x: 9, y: 2, z: 7 });
  const reset = run.controller.snapshot();
  assert.deepEqual(reset.safeRecoveryPoint, { x: 9, y: 2, z: 7 });
  assert.equal(reset.state, 'Grounded');
  assert.equal(reset.lockedTargetId, null);
  assert.equal(reset.cableProgress, 0);
  assert.equal(reset.pullProgress, 0);
  assert.equal(reset.recoveryTrigger, 'none');
});

test('the final Recovering update performs exactly one motor position write', () => {
  const run = fixture();
  run.controller.update(input({ held: true, pressed: true }), DT);
  advanceTo(run.controller, 'Pulling');
  run.setSupported(false);
  run.controller.update(input({ released: true }), DT);
  run.setRecovery(true);
  assert.equal(run.controller.update(input(), DT).state, 'Recovering');
  run.setRecovery(false);
  for (let update = 0; update < 26; update += 1) {
    assert.equal(run.controller.update(input(), DT).state, 'Recovering');
  }
  const originalWrite = run.motor.writeKinematic.bind(run.motor);
  let writes = 0;
  run.motor.writeKinematic = (...args) => {
    writes += 1;
    originalWrite(...args);
  };
  assert.equal(run.controller.update(input(), DT).state, 'Grounded');
  assert.equal(writes, 1);
});
