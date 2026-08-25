// @ts-nocheck -- Node 22 strips TypeScript and these tests exercise browser-facing Three classes.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Vector3 } from 'three';

import {
  ACTION_CAMERA_EXIT_SETTLE_UPDATES,
  IsoFollowCamera,
  resolveIsoCameraMotionProfile,
} from '../src/camera/IsoFollowCamera.ts';
import {
  MAJOR_LANDMARK_CAMERA,
  resolveMajorLandmarkCameraAnchor,
  resolveMajorLandmarkCameraPull,
} from '../src/camera/LandmarkCameraComposition.ts';

if (!globalThis.window) {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { innerWidth: 1600, innerHeight: 900 },
  });
}

test('major-landmark framing activates continuously and never pins a radial walk', () => {
  const epsilon = 1e-6;
  assert.equal(resolveMajorLandmarkCameraPull(MAJOR_LANDMARK_CAMERA.cutoffDistance), 0);
  assert.equal(resolveMajorLandmarkCameraPull(MAJOR_LANDMARK_CAMERA.cutoffDistance + epsilon), 0);
  assert.ok(resolveMajorLandmarkCameraPull(MAJOR_LANDMARK_CAMERA.cutoffDistance - epsilon) < epsilon);
  assert.equal(
    resolveMajorLandmarkCameraPull(MAJOR_LANDMARK_CAMERA.peakDistance),
    MAJOR_LANDMARK_CAMERA.maximumPull,
  );

  const landmark = { x: 0, z: 0 };
  const unit = Math.SQRT1_2;
  const distances = [10.5, 9, 7, 5.5];
  const anchors = distances.map((distance) => resolveMajorLandmarkCameraAnchor(
    { x: distance * unit, y: 5, z: distance * unit },
    landmark,
  ));
  const radii = anchors.map((anchor) => Math.hypot(anchor.x, anchor.z));

  for (let index = 1; index < radii.length; index += 1) {
    assert.ok(radii[index] < radii[index - 1], 'camera anchor must advance toward the landmark');
    const playerTravel = distances[index - 1] - distances[index];
    const cameraTravel = radii[index - 1] - radii[index];
    assert.ok(cameraTravel >= playerTravel * 0.35, 'camera must retain a meaningful share of player translation');
  }
});

test('major-landmark framing reaches zero continuously through the landmark center', () => {
  assert.equal(resolveMajorLandmarkCameraPull(0), 0);

  const landmark = { x: 0, z: 0 };
  const epsilon = 1e-5;
  const before = resolveMajorLandmarkCameraAnchor({ x: -epsilon, y: 5, z: 0 }, landmark);
  const center = resolveMajorLandmarkCameraAnchor({ x: 0, y: 5, z: 0 }, landmark);
  const after = resolveMajorLandmarkCameraAnchor({ x: epsilon, y: 5, z: 0 }, landmark);

  assertVectorClose(center, { x: 0, y: 5, z: 0 });
  assert.ok(before.x < center.x && center.x < after.x);
  assert.ok(Math.abs(before.x) < epsilon && Math.abs(after.x) < epsilon);

  let previousRadius = 0;
  for (let sample = 1; sample <= 480; sample += 1) {
    const distance = (MAJOR_LANDMARK_CAMERA.cutoffDistance * sample) / 480;
    const radius = distance - resolveMajorLandmarkCameraPull(distance);
    assert.ok(radius > previousRadius, `camera anchor pinned near distance ${distance}`);
    previousRadius = radius;
  }
});

test('legacy action profile retains bounded lead while exploration bypasses it', () => {
  assert.deepEqual(resolveIsoCameraMotionProfile(false, 8.5), {
    velocityLookAhead: 0.42,
    maximumLookAhead: 2.4,
    followSharpness: 8.5,
  });
  assert.deepEqual(resolveIsoCameraMotionProfile(true, 8.5), {
    velocityLookAhead: 0,
    maximumLookAhead: 0,
    followSharpness: 5.25,
  });

  const camera = new IsoFollowCamera({ followSharpness: 8.5 });
  const player = new Vector3(2, 5, -2);
  const target = new Vector3(4, 5, -4);
  camera.snap(target, player);
  camera.update(target, player, new Vector3(50, 0, -50), 1 / 60, 'direct');
  camera.present(player, 1);
  assertVectorClose(camera.focus, { x: 4, y: 5.9, z: -4 });
});

test('player and camera use one render alpha with continuous fixed-step boundaries', () => {
  const camera = new IsoFollowCamera({ followSharpness: 8.5 });
  const previousPlayer = new Vector3(0, 5, 0);
  const currentPlayer = new Vector3(0.1, 5, -0.1);
  const nextPlayer = new Vector3(0.2, 5, -0.2);
  const zeroVelocity = new Vector3();

  camera.snap(previousPlayer, previousPlayer);
  camera.update(currentPlayer, currentPlayer, zeroVelocity, 1 / 60, 'direct');

  for (const alpha of [0, 0.25, 0.5, 0.75, 1]) {
    const renderedPlayer = new Vector3().lerpVectors(previousPlayer, currentPlayer, alpha);
    camera.present(renderedPlayer, alpha);
    assertVectorClose(camera.focus, {
      x: renderedPlayer.x,
      y: renderedPlayer.y + 0.9,
      z: renderedPlayer.z,
    });
  }

  camera.present(currentPlayer, 1);
  const endOfUpdate = camera.focus.clone();
  camera.update(nextPlayer, nextPlayer, zeroVelocity, 1 / 60, 'direct');
  camera.present(currentPlayer, 0);
  assertVectorClose(camera.focus, endOfUpdate);

  const firstPresentation = camera.focus.clone();
  camera.present(currentPlayer, 0);
  assertVectorClose(camera.focus, firstPresentation);
});

test('camera interpolates only the composition offset around rendered player translation', () => {
  const camera = new IsoFollowCamera({ followSharpness: 8.5 });
  const previousPlayer = new Vector3(0, 5, 0);
  const currentPlayer = new Vector3(0.1, 5, -0.1);
  const previousTarget = new Vector3(4, 5, 0);
  const currentTarget = new Vector3(3.1, 5, -0.1);

  camera.snap(previousTarget, previousPlayer);
  camera.update(currentTarget, currentPlayer, new Vector3(), 1 / 60, 'direct');
  const offsets = camera.getPresentationOffsets();
  const renderedPlayer = new Vector3().lerpVectors(previousPlayer, currentPlayer, 0.5);
  camera.present(renderedPlayer, 0.5);

  assertVectorClose(camera.focus, {
    x: renderedPlayer.x + (offsets.previous.x + offsets.current.x) * 0.5,
    y: renderedPlayer.y + (offsets.previous.y + offsets.current.y) * 0.5,
    z: renderedPlayer.z + (offsets.previous.z + offsets.current.z) * 0.5,
  });
});

test('direct walking response does not retain a post-stop composition tail', () => {
  const camera = new IsoFollowCamera({ followSharpness: 8.5 });
  const player = new Vector3(2, 5, -2);
  const movingTarget = new Vector3(-2, 5, -6);
  const stoppedTarget = new Vector3(-1.5, 5, -5.5);

  camera.snap(movingTarget, player);
  camera.update(stoppedTarget, player, new Vector3(), 1 / 60, 'direct');
  camera.present(player, 1);
  const stoppedFocus = camera.focus.clone();

  for (let update = 0; update < 30; update += 1) {
    camera.update(stoppedTarget, player, new Vector3(), 1 / 60, 'direct');
    camera.present(player, 1);
    assertVectorClose(camera.focus, stoppedFocus);
  }
});

test('moving-player action states preserve legacy world-space damping and velocity lead', () => {
  const followSharpness = 8.5;
  const deltaSeconds = 1 / 60;
  const blend = 1 - Math.exp(-followSharpness * deltaSeconds);
  const camera = new IsoFollowCamera({ followSharpness });
  const previousPlayer = new Vector3(0, 5, 0);
  const currentPlayer = new Vector3(0.5, 5, -0.25);
  const actionTarget = new Vector3(4, 6, -3);
  const velocity = new Vector3(2, 0, -1);

  camera.snap(previousPlayer, previousPlayer);
  const previousFocus = camera.focus.clone();
  camera.update(actionTarget, currentPlayer, velocity, deltaSeconds, 'damped');

  const desiredFocus = new Vector3(
    actionTarget.x + velocity.x * 0.42,
    actionTarget.y + 0.9,
    actionTarget.z + velocity.z * 0.42,
  );
  const expectedCurrent = previousFocus.clone().lerp(desiredFocus, blend);
  camera.present(new Vector3().lerpVectors(previousPlayer, currentPlayer, 1), 1);
  assertVectorClose(camera.focus, expectedCurrent);

  camera.present(new Vector3().lerpVectors(previousPlayer, currentPlayer, 0.5), 0.5);
  assertVectorClose(camera.focus, previousFocus.clone().lerp(expectedCurrent, 0.5));
});

test('camera ownership transitions enter continuously and use a bounded action-exit settle', () => {
  const camera = new IsoFollowCamera({ followSharpness: 8.5 });
  const previousPlayer = new Vector3(0, 5, 0);
  const actionPlayer = new Vector3(0.5, 5, -0.25);
  const exitPlayer = new Vector3(1, 5, -0.5);
  const actionTarget = new Vector3(6, 7, -4);
  const explorationOffset = new Vector3(1.5, 0, -1);
  const explorationTarget = exitPlayer.clone().add(explorationOffset);

  camera.snap(previousPlayer, previousPlayer);
  const explorationEndpoint = camera.focus.clone();
  camera.update(actionTarget, actionPlayer, new Vector3(), 1 / 60, 'damped');
  camera.present(previousPlayer, 0);
  assertVectorClose(camera.focus, explorationEndpoint);

  camera.present(actionPlayer, 1);
  const actionEndpoint = camera.focus.clone();
  const explorationEndpointTarget = explorationTarget.clone().add(new Vector3(0, 0.9, 0));
  camera.update(explorationTarget, exitPlayer, new Vector3(), 1 / 60, 'direct');
  camera.present(actionPlayer, 0);
  assertVectorClose(camera.focus, actionEndpoint);
  camera.present(exitPlayer, 1);
  const firstExitEndpoint = camera.focus.clone();
  assert.ok(firstExitEndpoint.distanceTo(actionEndpoint) > 0);
  assert.ok(firstExitEndpoint.distanceTo(explorationEndpointTarget) > 0);
  assert.ok(
    firstExitEndpoint.distanceTo(explorationEndpointTarget)
      < actionEndpoint.distanceTo(explorationEndpointTarget),
  );

  let movingPlayer = exitPlayer.clone();
  let movingTarget = explorationTarget.clone();
  for (let update = 1; update < ACTION_CAMERA_EXIT_SETTLE_UPDATES; update += 1) {
    movingPlayer = movingPlayer.clone().add(new Vector3(0.1, 0, -0.05));
    movingTarget = movingPlayer.clone().add(explorationOffset);
    camera.update(movingTarget, movingPlayer, new Vector3(), 1 / 60, 'direct');
    camera.present(movingPlayer, 1);
  }
  const settledTarget = movingTarget.clone().add(new Vector3(0, 0.9, 0));
  assertVectorClose(camera.focus, settledTarget);

  camera.update(movingTarget, movingPlayer, new Vector3(), 1 / 60, 'direct');
  camera.present(movingPlayer, 1);
  assertVectorClose(camera.focus, settledTarget);
});

test('reduced motion removes action velocity lead without changing action focus authority', () => {
  const followSharpness = 8.5;
  const reducedSharpness = 5.25;
  const deltaSeconds = 1 / 60;
  const blend = 1 - Math.exp(-reducedSharpness * deltaSeconds);
  const camera = new IsoFollowCamera({ followSharpness });
  const player = new Vector3(0, 5, 0);
  const movedPlayer = new Vector3(1, 5, 0);
  const target = new Vector3(5, 6, -3);

  camera.snap(player, player);
  const previousFocus = camera.focus.clone();
  camera.setReducedMotion(true);
  camera.update(target, movedPlayer, new Vector3(20, 0, -20), deltaSeconds, 'damped');
  camera.present(movedPlayer, 1);

  const desiredWithoutLead = target.clone().add(new Vector3(0, 0.9, 0));
  assertVectorClose(camera.focus, previousFocus.clone().lerp(desiredWithoutLead, blend));
});

test('combat yaw eases within the bounded offset and interpolates at render time', () => {
  const camera = new IsoFollowCamera({ yawResponseSharpness: 12 });
  const player = new Vector3(0, 5, 0);
  camera.snap(player, player);
  camera.update(player, player, new Vector3(), 1 / 60, 'damped', -80);

  const entered = camera.getPresentationOffsets().yawOffsetDegrees;
  assert.equal(entered.previous, 0);
  assert.ok(entered.current < 0 && entered.current > -8);
  camera.present(player, 0.5);
  assert.ok(Math.abs(
    camera.getPresentationOffsets().yawOffsetDegrees.presented - entered.current * 0.5,
  ) <= 1e-12);

  for (let update = 0; update < 60; update += 1) {
    camera.update(player, player, new Vector3(), 1 / 60, 'damped', -8);
  }
  const settledCombat = camera.getPresentationOffsets().yawOffsetDegrees.current;
  assert.ok(settledCombat <= -7.999 && settledCombat >= -8);

  for (let update = 0; update < 120; update += 1) {
    camera.update(player, player, new Vector3(), 1 / 60, 'damped', 80);
  }
  const settledPositiveCombat = camera.getPresentationOffsets().yawOffsetDegrees.current;
  assert.ok(settledPositiveCombat >= 7.999 && settledPositiveCombat <= 8);

  for (let update = 0; update < 60; update += 1) {
    camera.update(player, player, new Vector3(), 1 / 60, 'direct', 0);
  }
  const settledExploration = camera.getPresentationOffsets().yawOffsetDegrees.current;
  assert.ok(Math.abs(settledExploration) <= 0.001);
});

function assertVectorClose(
  actual: Readonly<{ x: number; y: number; z: number }>,
  expected: Readonly<{ x: number; y: number; z: number }>,
): void {
  assert.ok(Math.abs(actual.x - expected.x) <= 1e-10, `x ${actual.x} !== ${expected.x}`);
  assert.ok(Math.abs(actual.y - expected.y) <= 1e-10, `y ${actual.y} !== ${expected.y}`);
  assert.ok(Math.abs(actual.z - expected.z) <= 1e-10, `z ${actual.z} !== ${expected.z}`);
}
