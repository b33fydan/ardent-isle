// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COMBAT_INTERRUPT_LATCH_UPDATES,
  GrapplePresentationFrameCache,
  GRAPPLE_FIRST_CONTACT_RADIUS,
  resolveGrappleFirstUsePrompt,
  resolveGrapplePresentationFrame,
  resolveGrapplePresentationTruth,
  resolvePresentedGrappleAnchorId,
  resolvePresentedGrappleTarget,
} from '../src/app/GrapplePresentationTruth.ts';

const selected = {
  anchorId: 'live-anchor',
  anchor: {
    expectedDigest: 'live-digest',
    definition: {
      socket: { x: 1, y: 2, z: 3 },
      landing: { x: 4, y: 5, z: 6 },
    },
  },
};

function snapshot(state, overrides = {}) {
  return {
    state,
    selection: { selected, evaluations: [] },
    lockedTargetId: 'locked-anchor',
    lockedTargetKind: 'fixed-anchor',
    lockedTargetDigest: 'locked-digest',
    lockedSocket: { x: 7, y: 8, z: 9 },
    lockedLanding: { x: 10, y: 11, z: 12 },
    combatSelection: {
      eligible: false,
      targetId: null,
      targetDigest: null,
      definition: null,
    },
    ...overrides,
  };
}

test('grounded and seeking present current eligibility', () => {
  for (const state of ['Grounded', 'Seeking']) {
    assert.equal(resolveGrapplePresentationTruth(state), 'dynamic');
    assert.equal(resolvePresentedGrappleAnchorId(snapshot(state)), 'live-anchor');
  }
});

test('an eligible combat ward categorically owns the dynamic cue without highlighting a traversal fork', () => {
  const combat = snapshot('Seeking', {
    combatSelection: {
      eligible: true,
      targetId: 'court-ward',
      targetDigest: 'ward-digest',
      definition: { socket: { x: -31.5, y: 9.35, z: -28.5 } },
    },
  });
  assert.equal(resolvePresentedGrappleAnchorId(combat), null);
  assert.deepEqual(resolvePresentedGrappleTarget(combat), {
    kind: 'fixed-combat-socket',
    id: 'court-ward',
    digest: 'ward-digest',
    socket: { x: -31.5, y: 9.35, z: -28.5 },
    landing: null,
  });
});

test('locked combat truth remains the sole cue during cable flight', () => {
  const combat = snapshot('Firing', {
    lockedTargetId: 'court-ward',
    lockedTargetKind: 'fixed-combat-socket',
    lockedTargetDigest: 'ward-digest',
    lockedSocket: { x: -31.5, y: 9.35, z: -28.5 },
    lockedLanding: null,
  });
  assert.equal(resolvePresentedGrappleAnchorId(combat), null);
  assert.equal(resolvePresentedGrappleTarget(combat)?.id, 'court-ward');
});

test('interrupt latch remains coherent, taut, and non-actionable for exactly 18 updates', () => {
  const latchedTarget = Object.freeze({
    kind: 'fixed-combat-socket',
    id: 'court-ward',
    digest: 'ward-digest',
    socket: Object.freeze({ x: -31.5, y: 9.35, z: -28.5 }),
    landing: null,
  });
  const afterInterrupt = snapshot('Grounded');
  assert.equal(COMBAT_INTERRUPT_LATCH_UPDATES, 18);
  for (let remaining = COMBAT_INTERRUPT_LATCH_UPDATES; remaining >= 1; remaining -= 1) {
    const frame = resolveGrapplePresentationFrame(afterInterrupt, latchedTarget, remaining);
    assert.deepEqual(frame.target, latchedTarget);
    assert.equal(frame.actionableTarget, null, 'a committed ward cannot remain input-eligible');
    assert.equal(frame.tetherPhase, 'taut');
  }
  const released = resolveGrapplePresentationFrame(afterInterrupt, latchedTarget, 0);
  assert.equal(released.target?.kind, 'fixed-anchor');
  assert.equal(released.target?.id, 'live-anchor');
  assert.equal(released.actionableTarget?.id, 'live-anchor');
  assert.equal(released.tetherPhase, 'hidden');
});

test('the runtime cache preserves target and frame identities without drifting exact socket truth', () => {
  const cache = new GrapplePresentationFrameCache();
  const combatSocket = { x: -31.5, y: 9.35, z: -28.5 };
  const combat = snapshot('Seeking', {
    combatSelection: {
      eligible: true,
      targetId: 'court-ward',
      targetDigest: 'ward-digest',
      definition: { socket: combatSocket },
    },
  });
  const firstFrame = cache.resolve(combat, null, 0);
  const firstTarget = firstFrame.target;
  assert.equal(firstTarget?.socket, combatSocket, 'socket truth must remain the exact source object');
  const secondFrame = cache.resolve(combat, null, 0);
  assert.equal(secondFrame, firstFrame, 'frame scratch must be reused');
  assert.equal(secondFrame.target, firstTarget, 'target scratch must be reused');

  const lockedSocket = { x: -30.5, y: 9.1, z: -27.5 };
  const locked = snapshot('Firing', {
    lockedTargetId: 'court-ward',
    lockedTargetKind: 'fixed-combat-socket',
    lockedTargetDigest: 'locked-ward-digest',
    lockedSocket,
    lockedLanding: null,
  });
  const lockedFrame = cache.resolve(locked, null, 0);
  assert.equal(lockedFrame, firstFrame);
  assert.equal(lockedFrame.target, firstTarget);
  assert.equal(lockedFrame.target?.socket, lockedSocket);
  assert.equal(lockedFrame.tetherPhase, 'flight');
});

test('firing and pulling present only immutable locked truth', () => {
  for (const state of ['Firing', 'Pulling']) {
    assert.equal(resolveGrapplePresentationTruth(state), 'locked');
    assert.equal(resolvePresentedGrappleAnchorId(snapshot(state)), 'locked-anchor');
  }
});

test('landing, falling, and recovering hide actionable target truth', () => {
  for (const state of ['Landing', 'Falling', 'Recovering']) {
    assert.equal(resolveGrapplePresentationTruth(state), 'hidden');
    assert.equal(resolvePresentedGrappleAnchorId(snapshot(state)), null);
  }
});

const FIRST_CONTACT = Object.freeze({ x: -20, z: -15 });

function prompt(overrides = {}) {
  return resolveGrappleFirstUsePrompt({
    promptSeen: false,
    state: 'Grounded',
    player: FIRST_CONTACT,
    contactPoint: FIRST_CONTACT,
    outboundResident: true,
    outboundVisible: true,
    outboundAnchorId: 'retrieval-span:far',
    selectedAnchorId: null,
    invalidHoldSeconds: 0,
    ...overrides,
  });
}

test('the first-use line is gated by contact plus a resident visible outbound fork', () => {
  assert.equal(prompt(), 'visible');
  assert.equal(prompt({ outboundResident: false }), 'hidden');
  assert.equal(prompt({ outboundVisible: false }), 'hidden');
  assert.equal(prompt({ promptSeen: true }), 'hidden');
  assert.equal(prompt({
    player: { x: FIRST_CONTACT.x + GRAPPLE_FIRST_CONTACT_RADIUS + 0.01, z: FIRST_CONTACT.z },
  }), 'hidden');
  assert.equal(prompt({ selectedAnchorId: 'retrieval-span:far' }), 'valid');
  assert.equal(prompt({ selectedAnchorId: 'retrieval-span:return' }), 'visible');
});

test('an invalid hold contracts the same line for one bounded 150 ms window', () => {
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.149 }), 'visible');
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.15 }), 'invalid');
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.299 }), 'invalid');
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.3 }), 'visible');
  assert.equal(prompt({ state: 'Pulling', invalidHoldSeconds: 0.2 }), 'hidden');
});
