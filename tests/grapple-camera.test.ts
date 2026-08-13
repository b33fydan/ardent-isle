// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  resolveGrappleCameraAnchor,
  resolveGroundedRouteCameraAnchor,
  resolveGroundedRouteInfluence,
} from '../src/camera/GrappleCameraComposition.ts';
import { resolveIsoCameraMotionProfile } from '../src/camera/IsoFollowCamera.ts';

const RETRIEVAL_ROUTE = Object.freeze({
  pads: Object.freeze([
    Object.freeze({ id: 'near', position: Object.freeze({ x: -20, y: 6, z: -15 }) }),
    Object.freeze({ id: 'far', position: Object.freeze({ x: -26, y: 7, z: -19 }) }),
  ]),
  anchors: Object.freeze([
    Object.freeze({
      id: 'far-anchor',
      socket: Object.freeze({ x: -27, y: 11, z: -20 }),
      landing: Object.freeze({ x: -26, y: 7, z: -19 }),
    }),
    Object.freeze({
      id: 'return-anchor',
      socket: Object.freeze({ x: -19, y: 9, z: -14 }),
      landing: Object.freeze({ x: -20, y: 6, z: -15 }),
    }),
  ]),
});

test('seeking camera pull is bounded and leaves target truth out of the API', () => {
  const result = resolveGrappleCameraAnchor({
    state: 'seeking',
    player: { x: 0, y: 5, z: 0 },
    socket: { x: 20, y: 12, z: -20 },
  });
  assert.ok(Math.hypot(result.x, result.y - 5, result.z) <= 3.5 + 1e-12);
  assert.ok(result.x > 0 && result.z < 0 && result.y > 5);
});

test('pulling frames the player and declared landing while grounded stays exact', () => {
  const player = { x: -20, y: 6, z: -15 };
  const pulling = resolveGrappleCameraAnchor({
    state: 'pulling',
    player,
    landing: { x: -26, y: 7, z: -19 },
  });
  assert.ok(pulling.x < player.x && pulling.z < player.z && pulling.y > player.y);
  assert.deepEqual(resolveGrappleCameraAnchor({ state: 'grounded', player }), player);
});

test('grounded route composition frames the complete outbound and return beats before selection', () => {
  const near = resolveGroundedRouteCameraAnchor({ x: -20, y: 6, z: -15 }, RETRIEVAL_ROUTE);
  const far = resolveGroundedRouteCameraAnchor({ x: -26, y: 7, z: -19 }, RETRIEVAL_ROUTE);
  assert.deepEqual(near, {
    x: -22.690471401750326,
    y: 7.241756031577074,
    z: -16.86263404736561,
  });
  assert.deepEqual(far, {
    x: -23.128065465904996,
    y: 7.220918041084231,
    z: -17.01173763024192,
  });
  assert.ok(Math.hypot(near.x + 20, near.y - 6, near.z + 15) <= 3.5 + 1e-12);
  assert.ok(Math.hypot(far.x + 26, far.y - 7, far.z + 19) <= 3.5 + 1e-12);
});

test('grounded route framing is independent of route fact order', () => {
  const player = { x: -20, y: 6, z: -15 };
  const expected = resolveGroundedRouteCameraAnchor(player, RETRIEVAL_ROUTE);
  const reversed = resolveGroundedRouteCameraAnchor(player, {
    pads: [...RETRIEVAL_ROUTE.pads].reverse(),
    anchors: [...RETRIEVAL_ROUTE.anchors].reverse(),
  });
  assert.deepEqual(reversed, expected);
});

test('grounded route ownership eases from full at nine units to none at thirteen', () => {
  assert.equal(resolveGroundedRouteInfluence(9), 1);
  assert.equal(resolveGroundedRouteInfluence(11), 0.5);
  assert.equal(resolveGroundedRouteInfluence(13), 0);
  assert.equal(resolveGroundedRouteInfluence(100), 0);

  const nearPad = RETRIEVAL_ROUTE.pads[0].position;
  const atEleven = { x: nearPad.x + 11, y: nearPad.y, z: nearPad.z };
  const fullFrame = resolveGroundedRouteCameraAnchor(
    { x: nearPad.x + 9, y: nearPad.y, z: nearPad.z },
    RETRIEVAL_ROUTE,
  );
  const halfFrame = resolveGroundedRouteCameraAnchor(atEleven, RETRIEVAL_ROUTE);
  assert.ok(fullFrame && halfFrame);
  const halfPull = Math.hypot(
    halfFrame.x - atEleven.x,
    halfFrame.y - atEleven.y,
    halfFrame.z - atEleven.z,
  );
  assert.ok(halfPull <= 3.5 * 0.5 + 1e-12);
});

test('grounded route framing declines ownership at the boundary and incomplete facts', () => {
  const nearPad = RETRIEVAL_ROUTE.pads[0].position;
  assert.equal(
    resolveGroundedRouteCameraAnchor(
      { x: nearPad.x + 13, y: nearPad.y, z: nearPad.z },
      RETRIEVAL_ROUTE,
    ),
    null,
  );
  assert.equal(resolveGroundedRouteCameraAnchor(nearPad, { pads: [], anchors: RETRIEVAL_ROUTE.anchors }), null);
  assert.equal(resolveGroundedRouteCameraAnchor(nearPad, { pads: RETRIEVAL_ROUTE.pads, anchors: [] }), null);
});

test('action-state camera branches ignore grounded route framing', () => {
  const player = { x: -20, y: 6, z: -15 };
  const socket = { x: -27, y: 11, z: -20 };
  const landing = { x: -26, y: 7, z: -19 };
  assert.deepEqual(
    resolveGrappleCameraAnchor({ state: 'seeking', player, socket, nearbyRoute: RETRIEVAL_ROUTE }),
    resolveGrappleCameraAnchor({ state: 'seeking', player, socket }),
  );
  assert.deepEqual(
    resolveGrappleCameraAnchor({ state: 'pulling', player, landing, nearbyRoute: RETRIEVAL_ROUTE }),
    resolveGrappleCameraAnchor({ state: 'pulling', player, landing }),
  );
});

test('falling prioritizes the safe recovery point rather than the socket', () => {
  const result = resolveGrappleCameraAnchor({
    state: 'falling',
    player: { x: -24, y: 2, z: -17 },
    socket: { x: -27, y: 11, z: -20 },
    recovery: { x: -20, y: 6, z: -15 },
  });
  assert.ok(result.x > -24 && result.y > 2 && result.z > -17);
  assert.ok(Math.hypot(result.x + 24, result.y - 2, result.z + 17) <= 2.25 + 1e-12);
});

test('reduced camera motion removes velocity impulse and changes only presentation damping', () => {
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
});

test('combat action states do not inherit grapple route or locked-target composition', () => {
  const player = { x: -31.5, y: 8, z: -25.5 };
  for (const state of ['attackwindup', 'attackactive', 'attackrecovery', 'dodging', 'hitstun']) {
    assert.deepEqual(resolveGrappleCameraAnchor({
      state,
      player,
      socket: { x: -27, y: 11, z: -20 },
      landing: { x: -26, y: 7, z: -19 },
      nearbyRoute: RETRIEVAL_ROUTE,
    }), player);
  }
});
